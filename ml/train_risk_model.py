"""Train and evaluate the Midsem Radar early-warning model on OULAD.

Framing
-------
For every module-presentation we cut the timeline at one third of its length (about
weeks 11-13 of a 38-week module) and only use what was known by then. The "midsem" is
the first tutor-marked assessment (TMA) due after that cut-off. A student counts as having
a poor midsem if they scored below 40 or never submitted it.

Features are deliberately ones a BITS course team also has, expressed relative to the class
so that the same model can score a BITS class:

    att_pct       share of days with any LMS activity, as a percentile in the class (attendance proxy)
    trend_pct     activity in the 2nd half of the window vs the 1st half, percentile (is attendance dropping?)
    score_pct     mean score on assessments so far, percentile in the class (quiz score vs class)
    on_time_frac  share of assessments due so far that were submitted on time
    missed_frac   share of assessments due so far that were never submitted
    lms_pct       total LMS clicks, percentile in the class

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

FEATURES = ["att_pct", "trend_pct", "score_pct", "on_time_frac", "missed_frac", "lms_pct"]
# Monotonic constraints keep the what-if simulator sane: more attendance never raises risk.
MONOTONIC = [-1, -1, -1, -1, 1, -1]
FEATURE_LABELS = {
    "att_pct": "Attendance / regular engagement (percentile in class)",
    "trend_pct": "Recent vs early engagement (percentile in class)",
    "score_pct": "Quiz / assessment scores so far (percentile in class)",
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
        cutoff = int(round(length / 3))
        a = assessments[(assessments.code_module == mod) & (assessments.code_presentation == pres)]
        tmas_after = a[(a.assessment_type == "TMA") & (a.date > cutoff)].sort_values("date")
        if tmas_after.empty:
            continue
        mid = tmas_after.iloc[0]
        due = a[(a.assessment_type != "Exam") & (a.date <= cutoff) & a.date.notna()]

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
        f["score_pct"] = f.mean_score.rank(pct=True)  # NaN stays NaN (nothing submitted yet)

        # --- Target: the "midsem" = first TMA after the cut-off
        m = sa[(sa.id_assessment == int(mid.id_assessment)) & sa.id_student.isin(ids)].set_index("id_student")
        f["mid_score"] = m.score.reindex(f.index)
        f["poor_midsem"] = ((f.mid_score.isna()) | (f.mid_score < 40)).astype(int)

        f = f.reset_index()
        f["code_module"], f["code_presentation"] = mod, pres
        f["cutoff_day"], f["mid_day"], f["n_due"] = cutoff, int(mid.date), n_due
        f = f.merge(students[["id_student", "gender", "disability", "final_result"]], on="id_student")
        rows.append(f)
        print(f"{mod} {pres}: cut-off day {cutoff}, midsem TMA day {int(mid.date)}, "
              f"{n_due} assessments before, {len(f)} students, {f.poor_midsem.mean():.0%} poor")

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
    """Simple rule a department could run today: low engagement OR a weak/missing first result."""
    low_engagement = df.att_pct <= 0.25
    weak_first = (df.missed_frac > 0) | (df.mean_score < 40)
    return (low_engagement | weak_first).astype(int).values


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
    Xtr, ytr, Xte, yte = train[FEATURES], train.poor_midsem.values, test[FEATURES], test.poor_midsem.values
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
    sat_tr = train[train.mid_score.notna()]
    sat_te = test[test.mid_score.notna()]
    quantiles = {}
    for q in (0.1, 0.5, 0.9):
        quantiles[q] = HistGradientBoostingRegressor(
            loss="quantile", quantile=q, max_iter=300, learning_rate=0.05,
            min_samples_leaf=40, random_state=SEED).fit(sat_tr[FEATURES], sat_tr.mid_score)
    lo = quantiles[0.1].predict(sat_te[FEATURES])
    med = quantiles[0.5].predict(sat_te[FEATURES])
    hi = quantiles[0.9].predict(sat_te[FEATURES])
    yt = sat_te.mid_score.values
    score_range = {
        "n_test": int(len(yt)),
        "mae_median": round(float(np.mean(np.abs(yt - med))), 2),
        "mae_predict_class_median": round(float(np.mean(np.abs(yt - np.median(sat_tr.mid_score)))), 2),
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
        "task": "Predict a poor 'midsem' (first TMA after the first third of the module: score < 40 or not "
                "submitted) using only data available by the end of the first third.",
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
        "rule_baseline": {"name": "Flag if bottom-quartile engagement OR any missed/<40 assessment so far",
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
