import { useEffect, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ShieldCheck } from '@phosphor-icons/react'
import { api } from './api'
import { Modal, Skeleton } from './ui'
import { EASE_OUT } from './lib'

/* eslint-disable @typescript-eslint/no-explicit-any */

function Stat({ value, label, sub, i }: { value: ReactNode; label: string; sub?: string; i: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className="p-4 rounded-xl bg-fill shadow-[inset_0_0_0_1px_var(--color-line)]"
      initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_OUT, delay: 0.05 + i * 0.05 }}>
      <div className="num text-[28px] font-semibold tracking-[-0.02em] leading-none">{value}</div>
      <div className="mt-2 text-[13px] text-ink-2">{label}</div>
      {sub && <div className="text-[11.5px] text-ink-3 mt-0.5">{sub}</div>}
    </motion.div>
  )
}

function Bar({ label, value, max = 1, strong }: { label: string; value: number; max?: number; strong?: boolean }) {
  const reduce = useReducedMotion()
  return (
    <div className="grid grid-cols-[minmax(0,170px)_1fr_52px] items-center gap-3 text-[13px]">
      <span className={strong ? 'text-ink font-medium' : 'text-ink-2'}>{label}</span>
      <div className="h-2 rounded-full bg-fill-2 overflow-hidden">
        <motion.div className="h-full w-full rounded-full origin-left" style={{ background: strong ? 'var(--color-accent)' : 'var(--color-ink-4)' }}
          initial={{ scaleX: reduce ? value / max : 0 }} animate={{ scaleX: value / max }} transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.2 }} />
      </div>
      <span className="num text-right text-ink">{value.toFixed(3)}</span>
    </div>
  )
}

function H({ children }: { children: ReactNode }) {
  return <h3 className="m-0 mt-9 mb-4 text-[17px] font-semibold tracking-[-0.015em]">{children}</h3>
}

export function AboutModel({ onClose }: { onClose: () => void }) {
  const [m, setM] = useState<any>(null)
  useEffect(() => { api.metrics().then(setM).catch(() => {}) }, [])

  return (
    <Modal onClose={onClose} title="About the model" eyebrow="How it was built and tested" width={820}>
      {!m ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-16" /><div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-40" /></div>
      ) : (
        <div className="text-[14px] text-ink-2 leading-relaxed">
          <p className="m-0">
            Trained on <b className="text-ink font-semibold">OULAD</b>, the Open University Learning Analytics Dataset (about 32,000 students; Kuzilek et al. 2017, CC BY 4.0).
            Tested on <b className="text-ink font-semibold">{m.split.n_test.toLocaleString()} students it never saw</b>, from a later term ({m.split.test_presentation}).
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <Stat i={0} value={m.model.roc_auc.toFixed(3)} label="ROC-AUC" sub={`logistic regression ${m.logistic_regression.roc_auc}`} />
            <Stat i={1} value={`${Math.round(m.model.recall * 100)}%`} label="of struggling students caught" sub="recall at our threshold" />
            <Stat i={2} value={`${Math.round(m.same_flag_budget.recall_model * 100)}%`} label="caught with the same flag budget" sub={`simple rule: ${Math.round(m.same_flag_budget.recall_rule * 100)}%`} />
            <Stat i={3} value={`±${m.score_range.mae_median}`} label="marks, predicted score error" sub={`class median guess: ±${m.score_range.mae_predict_class_median}`} />
          </div>

          <H>Recall on unseen students (higher is better)</H>
          <div className="flex flex-col gap-2.5">
            <Bar label="Gradient boosting (ours)" value={m.model.recall} strong />
            <Bar label="Logistic regression" value={m.logistic_regression.recall} />
            <Bar label="Rule a department would use" value={m.rule_baseline.recall} />
          </div>
          <p className="m-0 mt-3 text-[13px]">
            We tune for recall (threshold {m.threshold}, picked on training folds only). A missed struggling student can cost a failed course;
            a false alarm costs one friendly, optional phone call.
          </p>

          <H>Fairness check</H>
          <div className="grid sm:grid-cols-2 gap-3">
            {Object.entries(m.fairness).map(([attr, f]: any) => (
              <div key={attr} className="p-4 rounded-xl bg-fill shadow-[inset_0_0_0_1px_var(--color-line)]">
                <div className="flex items-center justify-between">
                  <span className="capitalize font-medium text-ink">{attr}</span>
                  <span className="num text-[12px] text-ink-3">recall gap {f.recall_gap}</span>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {f.groups.map((g: any) => (
                    <div key={g.group} className="grid grid-cols-[24px_1fr_44px] items-center gap-2 text-[12.5px]">
                      <span className="num text-ink-3">{g.group}</span>
                      <div className="h-1.5 rounded-full bg-fill-2 overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${g.recall * 100}%` }} /></div>
                      <span className="num text-right text-ink">{g.recall.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="m-0 mt-3 text-[13px]">Gaps are small but not zero. In a real deployment we would re-check every cohort and calibrate per group.</p>

          {(m.reason_classifier || m.question_tagger) && (
            <>
              <H>The AI parts</H>
              <div className="grid sm:grid-cols-2 gap-3">
                {m.reason_classifier && (
                  <div className="p-4 rounded-xl bg-fill shadow-[inset_0_0_0_1px_var(--color-line)]">
                    <div className="num text-[24px] font-semibold text-ink">{Math.round((m.reason_classifier.llm ?? m.reason_classifier.keyword_fallback).accuracy * 100)}%</div>
                    <div className="text-[13px] text-ink-2">check-in reasons sorted correctly</div>
                    <div className="text-[11.5px] text-ink-3 mt-1">{m.reason_classifier.llm?.name ?? 'keyword fallback'} · offline fallback {Math.round(m.reason_classifier.keyword_fallback.accuracy * 100)}%</div>
                  </div>
                )}
                {m.question_tagger && (
                  <div className="p-4 rounded-xl bg-fill shadow-[inset_0_0_0_1px_var(--color-line)]">
                    <div className="num text-[24px] font-semibold text-ink">{Math.round(m.question_tagger.agreement * 100)}%</div>
                    <div className="text-[13px] text-ink-2">agreement with official exam topic tags</div>
                    <div className="text-[11.5px] text-ink-3 mt-1">{m.question_tagger.paper}</div>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="mt-8 flex items-start gap-3 p-4 rounded-xl bg-canvas/60 shadow-[inset_0_0_0_1px_var(--color-line)] text-[13px]">
            <ShieldCheck size={18} className="text-accent-ink shrink-0 mt-0.5" />
            <p className="m-0">
              <b className="text-ink font-semibold">Honest limits.</b> Trained on Open University data, not BITS data; the demo class is fully synthetic.
              The next step is a consented pilot with real course-website data. Students opt in, and risk is only ever an offer of help.
            </p>
          </div>
        </div>
      )}
    </Modal>
  )
}
