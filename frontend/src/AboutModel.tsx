import { useEffect, useState } from 'react'
import { api } from './api'
import { Modal } from './ui'

/* eslint-disable @typescript-eslint/no-explicit-any */
export function AboutModel({ onClose }: { onClose: () => void }) {
  const [m, setM] = useState<any>(null)
  useEffect(() => { api.metrics().then(setM) }, [])

  return (
    <Modal onClose={onClose} title="About the model">
      {!m ? <div style={{ color: 'var(--text-muted)' }}>Loading…</div> : (
        <div className="flex flex-col gap-5 text-sm" style={{ color: 'var(--text-secondary)' }}>
          <p className="m-0">
            Trained on <b>OULAD</b> (Open University Learning Analytics Dataset, ~32,000 students;
            Kuzilek et al. 2017, CC BY 4.0). Task: {m.task} Tested on the <b>{m.split.test_presentation}</b> presentations
            — {m.split.n_test.toLocaleString()} students the model never saw, from a later academic term.
          </p>

          <div>
            <h3 className="mt-0 mb-2 text-[13px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Held-out results</h3>
            <table className="w-full border-collapse tabular-nums">
              <thead>
                <tr style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  <th className="text-left py-1">Model</th><th className="text-right">ROC-AUC</th>
                  <th className="text-right">Recall</th><th className="text-right">F1</th><th className="text-right">F2</th>
                </tr>
              </thead>
              <tbody>
                {[['Gradient boosting (ours)', m.model], ['Logistic regression', m.logistic_regression],
                  ['Rule baseline', m.rule_baseline]].map(([name, r]: any) => (
                  <tr key={name} style={{ borderTop: '1px solid #2e2e2c' }}>
                    <td className="py-1.5">{name}</td>
                    <td className="text-right">{r.roc_auc ?? '—'}</td>
                    <td className="text-right font-semibold" style={{ color: 'var(--text-primary)' }}>{r.recall}</td>
                    <td className="text-right">{r.f1}</td><td className="text-right">{r.f2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mb-0 mt-2">
              We tune for <b>recall</b> (threshold {m.threshold}, chosen on training folds only): a missed struggling
              student costs more than one extra friendly check-in. Flagging the same number of students as the rule
              ({m.same_flag_budget.flagged}), the model still finds {Math.round(m.same_flag_budget.recall_model * 100)}%
              of struggling students vs {Math.round(m.same_flag_budget.recall_rule * 100)}% for the rule.
            </p>
          </div>

          <div>
            <h3 className="mt-0 mb-2 text-[13px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Fairness check</h3>
            {Object.entries(m.fairness).map(([attr, f]: any) => (
              <div key={attr} className="mb-1">
                <b className="capitalize" style={{ color: 'var(--text-primary)' }}>{attr}</b>: recall gap {f.recall_gap},
                false-positive-rate gap {f.fpr_gap}
                {' '}({f.groups.map((g: any) => `${g.group}: recall ${g.recall}`).join(' · ')})
              </div>
            ))}
            <p className="mb-0 mt-1 text-xs">
              Gaps are small but not zero; in a real deployment we would re-check per cohort and calibrate per group.
            </p>
          </div>

          {m.reason_classifier && (
            <div>
              <h3 className="mt-0 mb-2 text-[13px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Check-in reason classifier</h3>
              <p className="m-0">
                {m.reason_classifier.dataset}. Offline keyword fallback:{' '}
                <b style={{ color: 'var(--text-primary)' }}>{Math.round(m.reason_classifier.keyword_fallback.accuracy * 100)}%</b>
                {m.reason_classifier.llm && (
                  <> · {m.reason_classifier.llm.name}: <b style={{ color: 'var(--text-primary)' }}>{Math.round(m.reason_classifier.llm.accuracy * 100)}%</b></>
                )}
              </p>
            </div>
          )}

          {m.question_tagger && (
            <div>
              <h3 className="mt-0 mb-2 text-[13px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>AI question tagger</h3>
              <p className="m-0">
                vs the official learning-outcome (CLO) tags on the {m.question_tagger.paper}:{' '}
                <b style={{ color: 'var(--text-primary)' }}>{Math.round(m.question_tagger.agreement * 100)}%</b> agreement
                ({Math.round(m.question_tagger.marks_weighted_agreement * 100)}% marks-weighted).
              </p>
            </div>
          )}

          <div>
            <h3 className="mt-0 mb-2 text-[13px] uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>Predicted score on the rest of the course</h3>
            <p className="m-0">
              Quantile models (10th/50th/90th). Median prediction off by {m.score_range.mae_median} marks on average
              (always predicting the class median: {m.score_range.mae_predict_class_median});
              the 80% band covers {Math.round(m.score_range.coverage_80pct_interval * 100)}% of true scores.
            </p>
          </div>

          <p className="m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
            Honest limits: trained on Open University data, not BITS data; the demo class is fully synthetic.
            Next step is a consented pilot with real course-website data. Students opt in, and risk is only ever framed
            as an offer of help.
          </p>
        </div>
      )}
    </Modal>
  )
}
