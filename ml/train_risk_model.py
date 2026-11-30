"""Train and evaluate the Midsem Radar early-warning model on OULAD.

Framing
-------
Midsem Radar runs right AFTER the midsems: before them there are too few graded components to
say anything reliable. For every module-presentation the "midsem" is the first tutor-marked
assessment (TMA) due after the first third of the module; in OULAD it falls 34-49% of the way
through, like a BITS midsem around week 8 of 16. We cut the timeline on the midsem's due date and
use only what was known by then (including the midsem score) to predict a poor FINAL result:
the student fails or withdraws (the OULAD analogue of a poor compre or an NC).

Features are ones a BITS course team also has, expressed relative to the class so that the
same model can score a BITS class:

    mid_pct       midsem score, percentile in the class (NaN if not submitted)
    score_pct     mean score on the other assessments so far (quizzes, labs), percentile
    att_pct       share of days with any LMS activity, percentile (attendance proxy)
    trend_pct     activity in the 2nd half of the window vs the 1st half, percentile
    on_time_frac  share of assessments due so far that were submitted on time
    missed_frac   share of assessments due so far that were never submitted
    lms_pct       total LMS clicks, percentile in the class

A second set of quantile models predicts the student's average score on the remaining
components (the TMAs, quizzes and exam after the midsem), which feeds the predicted score range.

Evaluation: train on the 2013B, 2013J and 2014B presentations, test on every 2014J
presentation (later in time, never seen in training). The decision threshold is picked on
out-of-fold predictions from the training presentations only, maximising F2 (recall counts
twice as much as precision: a missed struggling student costs more than one extra check-in).
"""
from __future__ import annotations

import json
import platform
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, brier_score_loss, f1_score,
                             fbeta_score, precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "oulad"
MODELS = ROOT / "models"

FEATURES = ["mid_pct", "score_pct", "att_pct", "trend_pct", "on_time_frac", "missed_frac", "lms_pct"]
# Monotonic constraints keep the what-if simulator sane: more attendance never raises risk.
MONOTONIC = [-1, -1, -1, -1, -1, 1, -1]
FEATURE_LABELS = {
    "mid_pct": "Midsem score (percentile in class)",
    "att_pct": "Attendance / regular engagement (percentile in class)",
    "trend_pct": "Recent vs early engagement (percentile in class)",
    "score_pct": "Other scores so far: quizzes, labs (percentile in class)",
    "on_time_frac": "Share of submissions on time",
    "missed_frac": "Share of submissions missed",
    "lms_pct": "LMS activity (percentile in class)",
}
TEST_PRESENTATION = "2014J"
SEED = 42


def load(name: str) -> pd.DataFrame:
    df = pd.read_parquet(RAW / f"{name}.parquet")
    for c in df.columns:
        if isinstance(df[c].dtype, pd.CategoricalDtype) or df[c].dtype == object:
            df[c] = df[c].astype(str)
    return df


def build_dataset() -> pd.DataFrame:
    courses = load("courses")
    assessments = load("assessments")
    sa = load("studentAssessment")
    info = load("studentInfo")
    reg = load("studentRegistration")
    print("loading studentVle ...")
    vle = load("studentVle")[["code_module", "code_presentation", "id_student", "date", "sum_click"]]

    for df, cols in [(assessments, ["date", "weight"]), (sa, ["date_submitted", "score", "is_banked"]),
                     (reg, ["date_registration", "date_unregistration"]),
                     (courses, ["module_presentation_length"]), (vle, ["date", "sum_click"])]:
        for c in cols:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    for df in (assessments, sa, info, reg, vle):
        for c in ("id_student", "id_assessment"):
            if c in df.columns:
                df[c] = pd.to_numeric(df[c]).astype("int64")

    rows = []
    for _, mp in courses.iterrows():
        mod, pres, length = mp.code_module, mp.code_presentation, int(mp.module_presentation_length)
        third = int(round(length / 3))
        a = assessments[(assessments.code_module == mod) & (assessments.code_presentation == pres)]
        tmas_after = a[(a.assessment_type == "TMA") & (a.date > third)].sort_values("date")
        if tmas_after.empty:
            continue
        mid = tmas_after.iloc[0]
        cutoff = int(mid.date)  # the day the midsem is due: everything after it is the future
        due = a[(a.assessment_type != "Exam") & (a.date <= cutoff) & a.date.notna()]
        later = a[(a.date > cutoff) | (a.assessment_type == "Exam")]

        students = info[(info.code_module == mod) & (info.code_presentation == pres)].merge(
            reg, on=["code_module", "code_presentation", "id_student"], how="left")
        # Only students still enrolled at the cut-off (the "class" a professor sees before the midsem)
        students = students[(students.date_unregistration.isna()) | (students.date_unregistration > cutoff)]
        students = students[(students.date_registration.isna()) | (students.date_registration <= cutoff)]
        if len(students) < 30:
            continue
        ids = students.id_student.values

        # --- LMS activity in [0, cutoff]
        v = vle[(vle.code_module == mod) & (vle.code_presentation == pres) &
                (vle.date >= 0) & (vle.date <= cutoff) & vle.id_student.isin(ids)]
        half = cutoff / 2
        days = v.groupby("id_student").date.nunique()
        clicks = v.groupby("id_student").sum_click.sum()
        a1 = v[v.date < half].groupby("id_student").date.nunique()
        a2 = v[v.date >= half].groupby("id_student").date.nunique()

        f = pd.DataFrame({"id_student": ids}).set_index("id_student")
        f["active_days"] = days.reindex(f.index).fillna(0)
        f["clicks"] = clicks.reindex(f.index).fillna(0)
        r1 = a1.reindex(f.index).fillna(0) / max(half, 1)
        r2 = a2.reindex(f.index).fillna(0) / max(cutoff - half, 1)
        f["trend_ratio"] = (r2 + 0.02) / (r1 + 0.02)

        # --- Assessments due by the cut-off
        s_due = sa[sa.id_assessment.isin(due.id_assessment) & sa.id_student.isin(ids)].merge(
            due[["id_assessment", "date"]], on="id_assessment")
        s_due = s_due[s_due.date_submitted <= cutoff]
        n_due = len(due)
        if n_due:
            on_time = s_due[(s_due.date_submitted <= s_due.date) | (s_due.is_banked == 1)]
            f["on_time_frac"] = on_time.groupby("id_student").size().reindex(f.index).fillna(0) / n_due
            f["missed_frac"] = 1 - s_due.groupby("id_student").size().reindex(f.index).fillna(0) / n_due
            f["mean_score"] = s_due.groupby("id_student").score.mean().reindex(f.index)
        else:
            f["on_time_frac"], f["missed_frac"], f["mean_score"] = 1.0, 0.0, np.nan

        # Class-relative percentiles (ties averaged), so the model transfers to another institution
        f["att_pct"] = f.active_days.rank(pct=True)
        f["trend_pct"] = f.trend_ratio.rank(pct=True)
        f["lms_pct"] = f.clicks.rank(pct=True)
        # --- Midsem score (the strongest post-midsem signal) and the other scores so far
        m = sa[(sa.id_assessment == int(mid.id_assessment)) & sa.id_student.isin(ids)].set_index("id_student")
        f["mid_score"] = m.score.reindex(f.index)
        others = s_due[s_due.id_assessment != int(mid.id_assessment)]
        f["other_score"] = others.groupby("id_student").score.mean().reindex(f.index)
        f["mid_pct"] = f.mid_score.rank(pct=True)      # NaN stays NaN (midsem not submitted)
        f["score_pct"] = f.other_score.rank(pct=True)  # NaN stays NaN (nothing else submitted)

        # --- Target: poor final result (fail or withdraw), the analogue of a poor compre / NC
        res = students.set_index("id_student").final_result.reindex(f.index)
        f["poor_final"] = res.isin(["Fail", "Withdrawn"]).astype(int)

        # --- Score-range target: average score on everything after the midsem (submitted only)
        rest = sa[sa.id_assessment.isin(later.id_assessment) & sa.id_student.isin(ids)]
        f["rest_score"] = rest.groupby("id_student").score.mean().reindex(f.index)

        f = f.reset_index()
        f["code_module"], f["code_presentation"] = mod, pres
        f["cutoff_day"], f["mid_day"], f["n_due"], f["length"] = cutoff, int(mid.date), n_due, length
        f = f.merge(students[["id_student", "gender", "disability", "final_result"]], on="id_student")
        rows.append(f)
        print(f"{mod} {pres}: midsem/cut-off day {cutoff} of {length} ({cutoff / length:.0%}), "
              f"{n_due} assessments so far, {len(f)} students, {f.poor_final.mean():.0%} fail/withdraw")

    return pd.concat(rows, ignore_index=True)


def metrics_at(y, p, thr) -> dict:
    pred = (p >= thr).astype(int)
    return {
        "roc_auc": round(float(roc_auc_score(y, p)), 4) if len(set(y)) > 1 else None,
        "pr_auc": round(float(average_precision_score(y, p)), 4) if len(set(y)) > 1 else None,
        "f1": round(float(f1_score(y, pred, zero_division=0)), 4),
        "f2": round(float(fbeta_score(y, pred, beta=2, zero_division=0)), 4),
        "recall": round(float(recall_score(y, pred, zero_division=0)), 4),
        "precision": round(float(precision_score(y, pred, zero_division=0)), 4),
        "flag_rate": round(float(pred.mean()), 4),
    }


def rule_baseline(df: pd.DataFrame) -> np.ndarray:
    """The rule a department would run after midsems: failed/missed the midsem OR low engagement."""
    low_engagement = df.att_pct <= 0.25
    weak_midsem = df.mid_score.isna() | (df.mid_score < 40)
    return (low_engagement | weak_midsem).astype(int).values


def make_clf():
    return HistGradientBoostingClassifier(
        max_iter=300, learning_rate=0.05, max_leaf_nodes=31, min_samples_leaf=40,
        l2_regularization=1.0, monotonic_cst=MONOTONIC, random_state=SEED)


def main() -> None:
    MODELS.mkdir(exist_ok=True)
    df = build_dataset()
    df.to_parquet(RAW / "features.parquet", index=False)

    train = df[df.code_presentation != TEST_PRESENTATION].reset_index(drop=True)
    test = df[df.code_presentation == TEST_PRESENTATION].reset_index(drop=True)
    Xtr, ytr, Xte, yte = train[FEATURES], train.poor_final.values, test[FEATURES], test.poor_final.values
    groups = train.code_module + "_" + train.code_presentation
    print(f"\ntrain {len(train):,} students / {groups.nunique()} presentations, "
          f"test {len(test):,} students / {test.code_module.nunique()} presentations ({TEST_PRESENTATION})")

    # --- Threshold from out-of-fold predictions on the training presentations only
    oof = np.zeros(len(train))
    for tr_idx, va_idx in GroupKFold(n_splits=5).split(Xtr, ytr, groups):
        m = make_clf().fit(Xtr.iloc[tr_idx], ytr[tr_idx])
        oof[va_idx] = m.predict_proba(Xtr.iloc[va_idx])[:, 1]
    grid = np.linspace(0.05, 0.9, 86)
    f2s = [fbeta_score(ytr, (oof >= t).astype(int), beta=2) for t in grid]
    thr = float(grid[int(np.argmax(f2s))])
    print(f"threshold (max F2 on out-of-fold train predictions): {thr:.2f}")

    clf = make_clf().fit(Xtr, ytr)
    p_te = clf.predict_proba(Xte)[:, 1]

    logreg = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                           LogisticRegression(max_iter=1000)).fit(Xtr, ytr)
    p_lr = logreg.predict_proba(Xte)[:, 1]
    oof_lr = np.zeros(len(train))
    for tr_idx, va_idx in GroupKFold(n_splits=5).split(Xtr, ytr, groups):
        m = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                          LogisticRegression(max_iter=1000)).fit(Xtr.iloc[tr_idx], ytr[tr_idx])
        oof_lr[va_idx] = m.predict_proba(Xtr.iloc[va_idx])[:, 1]
    thr_lr = float(grid[int(np.argmax([fbeta_score(ytr, (oof_lr >= t).astype(int), beta=2) for t in grid]))])

    base_te = rule_baseline(test)
    base = {
        "roc_auc": None, "pr_auc": None,
        "f1": round(float(f1_score(yte, base_te)), 4),
        "f2": round(float(fbeta_score(yte, base_te, beta=2)), 4),
        "recall": round(float(recall_score(yte, base_te)), 4),
        "precision": round(float(precision_score(yte, base_te)), 4),
        "flag_rate": round(float(base_te.mean()), 4),
    }
    gbm = metrics_at(yte, p_te, thr)
    gbm["brier"] = round(float(brier_score_loss(yte, p_te)), 4)
    lr = metrics_at(yte, p_lr, thr_lr)

    # Same flag budget as the rule: how many more struggling students do we catch?
    k = int(base_te.sum())
    top_k = np.zeros(len(p_te), dtype=int)
    top_k[np.argsort(-p_te)[:k]] = 1
    same_budget = {"flagged": k, "recall_model": round(float(recall_score(yte, top_k)), 4),
                   "recall_rule": base["recall"],
                   "precision_model": round(float(precision_score(yte, top_k)), 4),
                   "precision_rule": base["precision"]}

    # --- Per held-out module
    per_module = []
    for mod, g in test.groupby("code_module"):
        idx = g.index.values
        mm = metrics_at(yte[idx], p_te[idx], thr)
        per_module.append({"module": mod, "n": int(len(idx)), "poor_rate": round(float(yte[idx].mean()), 3),
                           "roc_auc": mm["roc_auc"], "recall": mm["recall"], "f1": mm["f1"]})

    # --- Fairness: compare error rates across gender and disability on the test set
    fairness = {}
    pred = (p_te >= thr).astype(int)
    for attr in ["gender", "disability"]:
        groups_out = []
        for val, g in test.groupby(attr):
            idx = g.index.values
            y, pr = yte[idx], pred[idx]
            neg = y == 0
            groups_out.append({
                "group": val, "n": int(len(idx)), "poor_rate": round(float(y.mean()), 3),
                "roc_auc": round(float(roc_auc_score(y, p_te[idx])), 4),
                "recall": round(float(recall_score(y, pr)), 4),
                "false_positive_rate": round(float(pr[neg].mean()), 4) if neg.any() else None,
                "flag_rate": round(float(pr.mean()), 4),
            })
        recalls = [g["recall"] for g in groups_out]
        fprs = [g["false_positive_rate"] for g in groups_out]
        fairness[attr] = {"groups": groups_out,
                          "recall_gap": round(max(recalls) - min(recalls), 4),
                          "fpr_gap": round(max(fprs) - min(fprs), 4)}

    # --- Predicted score range: quantile regressors on the midsem score (students who sat it)
    sat_tr = train[train.rest_score.notna()]
    sat_te = test[test.rest_score.notna()]
    quantiles = {}
    for q in (0.1, 0.5, 0.9):
        quantiles[q] = HistGradientBoostingRegressor(
            loss="quantile", quantile=q, max_iter=300, learning_rate=0.05,
            min_samples_leaf=40, random_state=SEED).fit(sat_tr[FEATURES], sat_tr.rest_score)
    lo = quantiles[0.1].predict(sat_te[FEATURES])
    med = quantiles[0.5].predict(sat_te[FEATURES])
    hi = quantiles[0.9].predict(sat_te[FEATURES])
    yt = sat_te.rest_score.values
    score_range = {
        "n_test": int(len(yt)),
        "mae_median": round(float(np.mean(np.abs(yt - med))), 2),
        "mae_predict_class_median": round(float(np.mean(np.abs(yt - np.median(sat_tr.rest_score)))), 2),
        "coverage_80pct_interval": round(float(np.mean((yt >= lo) & (yt <= hi))), 4),
        "mean_interval_width": round(float(np.mean(hi - lo)), 2),
    }

    # --- Feature importance by permutation on the test set (AUC drop)
    rng = np.random.default_rng(SEED)
    base_auc = roc_auc_score(yte, p_te)
    importance = {}
    for feat in FEATURES:
        drops = []
        for _ in range(3):
            Xp = Xte.copy()
            Xp[feat] = rng.permutation(Xp[feat].values)
            drops.append(base_auc - roc_auc_score(yte, clf.predict_proba(Xp)[:, 1]))
        importance[feat] = round(float(np.mean(drops)), 4)

    medians = {f: float(np.nanmedian(train[f])) for f in FEATURES}
    bundle = {"classifier": clf, "quantiles": quantiles, "features": FEATURES, "threshold": thr,
              "medians": medians, "feature_labels": FEATURE_LABELS,
              "sklearn_version": sklearn.__version__}
    joblib.dump(bundle, MODELS / "risk_model.joblib", compress=3)

    metrics = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset": "OULAD (Kuzilek et al. 2017, CC BY 4.0)",
        "task": "Right after the midsem (first TMA after the first third of the module, 34-49% of the way "
                "through), predict a poor final result (fail or withdraw) using only data available by then.",
        "score_range_target": "average score on the assessments after the midsem (TMAs, quizzes, exam)",
        "split": {"train_presentations": sorted(train.code_presentation.unique().tolist()),
                  "test_presentation": TEST_PRESENTATION,
                  "n_train": int(len(train)), "n_test": int(len(test)),
                  "n_train_module_presentations": int(groups.nunique()),
                  "n_test_module_presentations": int(test.code_module.nunique()),
                  "poor_rate_train": round(float(ytr.mean()), 4), "poor_rate_test": round(float(yte.mean()), 4)},
        "features": FEATURE_LABELS,
        "threshold": round(thr, 3),
        "threshold_rule": "maximise F2 on grouped 5-fold out-of-fold predictions (training presentations only)",
        "model": {"name": "Gradient boosting (HistGradientBoostingClassifier, monotonic constraints)", **gbm},
        "logistic_regression": {"threshold": round(thr_lr, 3), **lr},
        "rule_baseline": {"name": "Flag if the midsem was failed (<40) or missed, OR bottom-quartile engagement",
                          **base},
        "same_flag_budget": same_budget,
        "per_test_module": per_module,
        "fairness": fairness,
        "score_range": score_range,
        "permutation_importance_auc_drop": importance,
        "environment": {"python": platform.python_version(), "sklearn": sklearn.__version__},
    }
    (MODELS / "metrics.json").write_text(json.dumps(metrics, indent=2))
    print(json.dumps({k: metrics[k] for k in ["model", "logistic_regression", "rule_baseline",
                                                "same_flag_budget", "score_range"]}, indent=2))
    print(json.dumps(fairness, indent=2))
    print(json.dumps(importance, indent=2))


if __name__ == "__main__":
    main()
