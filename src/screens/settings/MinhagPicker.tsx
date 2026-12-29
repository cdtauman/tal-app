/** Choosing a custom, used in the settings and in the first run. */
import { useState } from 'preact/hooks';
import { minhagById, SETTING_OPTIONS, type MinhagSettings, type SettingKey } from '../../../engine/src/index.ts';
import type { MinhagChoice } from '../../core/model.ts';
import { texts } from '../../i18n/index.ts';
import { minhagStrings } from '../../i18n/strings/minhag.ts';
import { Choice, Notice, Section } from '../../ui/kit.tsx';
import {
  customsIn, GROUPS, minhagName, sameValue, SETTING_KEYS, settingName, settingValue, startOf, type MinhagDraft,
} from './minhagText.ts';
import { Fold } from './parts.tsx';

function SettingChoice<K extends SettingKey>({ name, offered, value, onChange }: {
  name: K; offered: readonly MinhagSettings[K][]; value: MinhagSettings[K] | undefined; onChange: (v: MinhagSettings[K]) => void;
}) {
  // Some values are lists, so the choice is made by position.
  const at = value === undefined ? -1 : offered.findIndex((v) => sameValue(v, value));
  return (
    <Choice
      label={settingName(name)} value={at < 0 ? null : at} onChange={(i) => onChange(offered[i]!)}
      options={offered.map((v, i) => ({ value: i, label: settingValue(name, v) }))}
    />
  );
}

export function MinhagPicker({ draft, saved, onChange }: {
  draft: MinhagDraft;
  /** Where "by hand" starts. Null on the first run, when nothing was chosen yet. */
  saved: MinhagSettings | null;
  onChange: (d: MinhagDraft) => void;
}) {
  const t = texts(minhagStrings);
  const current = draft.minhag && draft.minhag !== 'custom' ? minhagById(draft.minhag) : null;
  const [open, setOpen] = useState<string | null>(draft.minhag === 'custom' ? 'custom' : (current?.group ?? null));
  const toggle = (group: string): void => setOpen(open === group ? null : group);

  const setRule = (key: SettingKey, value: MinhagSettings[SettingKey]): void =>
    onChange({ ...draft, rules: { ...draft.rules, [key]: value } });
  const pick = (id: MinhagChoice): void => {
    if (id === 'custom') onChange({ minhag: 'custom', rules: saved ? structuredClone(saved) : {} });
    else onChange(startOf(minhagById(id)));
  };
  const openCustom = (): void => {
    if (open !== 'custom' && draft.minhag !== 'custom') pick('custom');
    toggle('custom');
  };

  return (
    <div class="rows">
      {GROUPS.map(({ group, name }) => (
        <Fold
          key={group} title={t[name]} open={open === group} onToggle={() => toggle(group)}
          {...(current?.group === group ? { value: minhagName(current.id) } : {})}
        >
          <Choice
            label={t.approach} value={current?.id ?? null} onChange={pick}
            options={customsIn(group).map((m) => ({ value: m.id, label: minhagName(m.id) }))}
          />
          {current?.group === group && SETTING_KEYS.filter((k) => current.choices[k]).map((k) => (
            <SettingChoice key={k} name={k} offered={current.choices[k]!} value={draft.rules[k]} onChange={(v) => setRule(k, v)} />
          ))}
        </Fold>
      ))}
      <Fold title={t.customGroup} value={t.customHint} open={open === 'custom'} onToggle={openCustom}>
        {SETTING_KEYS.map((k) => (
          <SettingChoice
            key={k} name={k} offered={SETTING_OPTIONS[k]} value={draft.minhag === 'custom' ? draft.rules[k] : undefined}
            onChange={(v) => setRule(k, v)}
          />
        ))}
      </Fold>
    </div>
  );
}

/** All eight values in words, before anything is saved, with a mark on the ones that were not confirmed. */
export function MinhagSummary({ draft }: { draft: MinhagDraft }) {
  const t = texts(minhagStrings);
  if (!draft.minhag) return null;
  const custom = draft.minhag === 'custom' ? null : minhagById(draft.minhag);
  return (
    <Section title={t.values}>
      <div class="card">
        <h3>{minhagName(draft.minhag)}</h3>
        <dl class="facts">
          {SETTING_KEYS.map((k) => {
            const value = draft.rules[k];
            return (
              <div key={k}>
                <dt>{settingName(k)}</dt>
                <dd>{value === undefined ? t.notChosen : settingValue(k, value)}</dd>
                {custom?.unconfirmed?.[k] && (
                  <dd class="uncertain">
                    <span class="badge">{t.uncertain}</span>
                    <span class="hint">{custom.choices[k] ? t.unknownDefault : t.guessed}</span>
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      </div>
      <Notice><p>{t.rabbiNote}</p><p>{t.namesNote}</p></Notice>
    </Section>
  );
}
