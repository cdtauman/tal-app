import { useState } from 'preact/hooks';
import { openRules, type Confidence } from '../../../engine/src/index.ts';
import { fill, plural, texts } from '../../i18n/index.ts';
import { policyPageStrings, policyText } from '../../i18n/strings/policy.ts';
import { Button, More, Page, Section } from '../../ui/kit.tsx';
import { askRabbi } from '../contact/AskRabbi.tsx';
import { Fold } from './parts.tsx';

/** Least certain first. */
const LEVELS: readonly { level: Confidence; hint: 'gapHint' | 'assumptionHint' | 'observedOnceHint' | 'confirmedHint' }[] = [
  { level: 'gap', hint: 'gapHint' },
  { level: 'assumption', hint: 'assumptionHint' },
  { level: 'observedOnce', hint: 'observedOnceHint' },
  { level: 'confirmed', hint: 'confirmedHint' },
];

const QUESTIONS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11'] as const;

export function RulesPage({ onBack }: { onBack: () => void }) {
  const t = texts(policyPageStrings);
  const [open, setOpen] = useState<Confidence | null>(null);
  const rules = openRules();
  const send = (): void => askRabbi({
    subject: t.title,
    body: [t.intro, '', t.questionsTitle, ...QUESTIONS.map((q, i) => `${i + 1}. ${t[q]}`), '', t.rulesTitle,
      ...LEVELS.flatMap(({ level }) => {
        const list = rules.filter((r) => r.rule.confidence === level);
        return list.length === 0 ? [] : [`${t[level]}:`, ...list.map(({ key }) => `- ${policyText(key)}`)];
      })].join('\n'),
  });
  return (
    <Page title={t.title} onBack={onBack}>
      <p>{t.intro}</p>
      <div><Button icon="mail" onClick={send}>{t.sendList}</Button></div>
      <More title={t.fullList}>
      <Section title={t.rulesTitle}>
        <div class="rows">
          {LEVELS.map(({ level, hint }) => {
            const list = rules.filter((r) => r.rule.confidence === level);
            if (list.length === 0) return null;
            return (
              <Fold
                key={level} title={t[level]} value={plural(t.ruleCount, list.length)} open={open === level}
                onToggle={() => setOpen(open === level ? null : level)}
              >
                <div class="fold-text">
                  <p class="hint">{t[hint]}</p>
                  <ul class="rule-list">
                    {list.map(({ key, rule }) => (
                      <li key={key}>
                        <span>{policyText(key)}</span>
                        {rule.rabbi.length > 0 && <span class="hint">{fill(t.related, { numbers: rule.rabbi.join(', ') })}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              </Fold>
            );
          })}
        </div>
      </Section>
      <Section title={t.questionsTitle}>
        <ol class="numbered">
          {QUESTIONS.map((q, i) => <li key={q}><span class="num">{i + 1}.</span><span>{t[q]}</span></li>)}
        </ol>
      </Section>
      </More>
    </Page>
  );
}
