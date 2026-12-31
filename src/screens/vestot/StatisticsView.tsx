/** Averages of the recorded cycles, and every cycle side by side. */
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { statistics, type CycleStats, type StatsRange, type Summary } from '../../../engine/src/index.ts';
import type { StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { currentLang, fill, languageInfo, plural, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { statisticsStrings } from '../../i18n/strings/statistics.ts';
import { axisTicks, datesRange, daysOf, highestOf, SERIES, type Series } from '../../logic/statistics.ts';
import { Checkbox, Empty, Field, More, Segmented } from '../../ui/kit.tsx';
import { Fold } from '../settings/parts.tsx';
import './statistics.css';

const number = (n: number): string => n.toLocaleString(languageInfo(currentLang()).locale);

const daysText = (n: number): string =>
  Number.isInteger(n) ? plural(texts(common).daysCount, n) : fill(texts(statisticsStrings).decimalDays, { n: number(n) });

const percent = (n: number, of: number): string => `${(n / of) * 100}%`;

function Card({ series, summary, scale }: { series: 'bleeding' | 'niddah' | 'length'; summary: Summary | null; scale: number }) {
  const t = texts(statisticsStrings);
  const range = (s: Summary): string =>
    s.min === s.max ? fill(t.same, { days: daysText(s.max) }) : fill(t.spread, { min: s.min, days: daysText(s.max) });
  return (
    <article class={`stat-card series-${series}`}>
      <h3>{t[series]}</h3>
      {summary === null && <p class="hint">{series === 'length' ? t.needNext : t.needHefsek}</p>}
      {summary?.count === 1 && <p>{fill(t.one, { days: daysText(summary.average) })}</p>}
      {summary !== null && summary.count > 1 && (
        <>
          <p class="stat-average">{fill(t.average, { days: daysText(summary.average) })}</p>
          <div class="stat-strip" aria-hidden="true">
            <i class="stat-band" style={{ insetInlineStart: percent(summary.min, scale), width: percent(summary.max - summary.min, scale) }} />
            <i class="stat-mean" style={{ insetInlineStart: percent(summary.average, scale) }} />
          </div>
          <ul class="stat-facts">
            <li>{range(summary)}</li>
            <li>{plural(t.fromCycles, summary.count)}</li>
          </ul>
        </>
      )}
      {series === 'length' && summary !== null && <p class="hint">{t.lengthNote}</p>}
    </article>
  );
}

function Chart({ cycles, visible, startOf }: {
  cycles: readonly CycleStats[]; visible: readonly Series[]; startOf: (c: CycleStats) => string;
}) {
  const t = texts(statisticsStrings);
  const name = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const last = cycles[cycles.length - 1]!;
  const newestFirst = [...cycles].reverse();
  const selected = cycles.find((c) => c.sightingId === chosen) ?? newestFirst.find((c) => c.length !== null) ?? last;
  const ticks = axisTicks(highestOf(cycles, visible));
  const top = ticks[ticks.length - 1]!;
  const value = (c: CycleStats, s: Series): string => {
    const days = daysOf(c, s);
    return days === null ? t.unknown : daysText(days);
  };
  // The latest cycle is at the far end, on the left when the page is right-to-left.
  useLayoutEffect(() => {
    const el = scroller.current!;
    el.scrollLeft = el.scrollWidth * (getComputedStyle(el).direction === 'rtl' ? -1 : 1);
  }, [cycles.length, last.sightingId]);
  return (
    <div class="chart">
      <p class="chart-caption" aria-hidden="true">{t.axisDays}</p>
      <div class="chart-frame">
        <div class="chart-axis num" aria-hidden="true">
          {ticks.map((n) => <span key={n} style={{ bottom: percent(n, top) }}>{n}</span>)}
        </div>
        <div class="chart-scroll" ref={scroller}>
          <fieldset class="chart-plot">
            <legend class="visually-hidden">{t.chooseCycle}</legend>
            <div class="chart-grid" aria-hidden="true">{ticks.map((n) => <i key={n} style={{ bottom: percent(n, top) }} />)}</div>
            {cycles.flatMap((c) => [
              ...(c.afterBirth ? [<span key={`${c.sightingId}-birth`} class="chart-birth" aria-hidden="true"><span>{t.birth}</span></span>] : []),
              <label key={c.sightingId} class="chart-cycle">
                <input
                  type="radio" name={name} checked={c === selected}
                  onChange={(e) => {
                    setChosen(c.sightingId);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  }}
                />
                <span class="visually-hidden">
                  {`${fill(t.cycle, { n: c.number })}, ${startOf(c)}. ${c.afterBirth ? `${t.birthBefore} ` : ''}`}
                  {SERIES.map((s) => `${t[s]}: ${value(c, s)}`).join(', ')}
                </span>
                <span class="chart-bars" aria-hidden="true">
                  {visible.map((s) => <i key={s} class={`bar series-${s}`} style={{ height: percent(daysOf(c, s) ?? 0, top) }} />)}
                </span>
                <span class="chart-number num" aria-hidden="true">{c.number}</span>
              </label>,
            ])}
          </fieldset>
        </div>
      </div>
      <p class="chart-caption">{t.axisTime}</p>
      <div class="chart-values">
        <h3>{fill(t.cycle, { n: selected.number })}</h3>
        <p>{startOf(selected)}</p>
        {selected.afterBirth && <p class="hint">{t.birthBefore}</p>}
        <dl>
          {SERIES.map((s) => (
            <div key={s}>
              <dt><i class={`bar series-${s}`} />{t[s]}</dt>
              <dd>{value(selected, s)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function DataTable({ cycles, startOf }: { cycles: readonly CycleStats[]; startOf: (c: CycleStats) => string }) {
  const t = texts(statisticsStrings);
  return (
    <More title={t.table}>
      <div class="stat-table" tabIndex={0} role="region" aria-label={t.table}>
        <table class="num">
          <thead>
            <tr>{[t.cycleColumn, t.startColumn, ...SERIES.map((s) => t[s])].map((title) => <th key={title} scope="col">{title}</th>)}</tr>
          </thead>
          <tbody>
            {[...cycles].reverse().map((c) => (
              <tr key={c.sightingId}>
                <th scope="row">{c.number}</th>
                <td>{startOf(c)}{c.afterBirth && <span class="hint">{t.birthBefore}</span>}</td>
                {SERIES.map((s) => <td key={s}>{daysOf(c, s) ?? t.unknown}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </More>
  );
}

function Results({ range, stored }: { range: StatsRange; stored: readonly StoredCycle[] }) {
  const store = useStore();
  const t = texts(statisticsStrings);
  const [chart, setChart] = useState(false);
  const [hidden, setHidden] = useState<readonly Series[]>([]);
  const s = statistics(store.result.cycles, range);
  if (s.cycles.length === 0) return <Empty>{t.emptyRange}</Empty>;
  const dates = new Map(stored.map((c) => [c.id, c.date]));
  const startOf = (c: CycleStats): string => `${isoText(dates.get(c.sightingId)!)}, ${hebrewOfDay(c.day)}`;
  const visible = SERIES.filter((x) => !hidden.includes(x));
  const scale = axisTicks(Math.max(...[s.bleeding, s.niddah, s.length].map((x) => x?.max ?? 0))).pop()!;
  return (
    <>
      <div class="stat-cards">
        <Card series="bleeding" summary={s.bleeding} scale={scale} />
        <Card series="niddah" summary={s.niddah} scale={scale} />
        <Card series="length" summary={s.length} scale={scale} />
      </div>
      <More title={texts(common).how}>
        <ul class="stack">{[t.howBleeding, t.howNiddah, t.howLength, t.howClean].map((x) => <li key={x}>{x}</li>)}</ul>
      </More>
      <div class="rows">
      <Fold title={t.chart} open={chart} onToggle={() => setChart(!chart)}>
        <div class="chart-fold">
        <p class="hint">{t.chartHint}</p>
        <div class="series-choice" role="group" aria-label={t.series}>
          {SERIES.map((x) => (
            <div key={x}>
              <Checkbox
                label={t[x]} checked={!hidden.includes(x)}
                onChange={(on) => setHidden((now) => (on ? now.filter((h) => h !== x) : [...now, x]))}
              />
              <i class={`bar series-${x}`} />
            </div>
          ))}
        </div>
        {visible.length === 0 ? <Empty>{t.noSeries}</Empty> : <Chart cycles={s.cycles} visible={visible} startOf={startOf} />}
        </div>
      </Fold>
      </div>
      <DataTable cycles={s.cycles} startOf={startOf} />
    </>
  );
}

export function StatisticsView() {
  const store = useStore();
  const t = texts(statisticsStrings);
  const stored = store.data.cycles;
  const [type, setType] = useState<StatsRange['type']>('last10');
  const [from, setFrom] = useState(stored[0]?.date ?? '');
  const [to, setTo] = useState(stored[stored.length - 1]?.date ?? '');
  if (store.result.cycles.length === 0) return <Empty>{t.empty}</Empty>;
  const range = type === 'dates' ? datesRange(from, to) : { type };
  return (
    <>
      <Segmented
        label={t.range} value={type} onChange={setType}
        options={[{ value: 'last10', label: t.last10 }, { value: 'all', label: t.all }, { value: 'dates', label: t.dates }]}
      />
      {type === 'dates' && (
        <div class="stat-dates">
          <div class="field-pair">
            <Field label={t.from} type="date" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
            <Field
              label={t.to} type="date" value={to} onInput={(e) => setTo(e.currentTarget.value)}
              {...(range ? {} : { error: t.datesWrong })}
            />
          </div>
          <p class="hint">{t.datesHint}</p>
        </div>
      )}
      {range && <Results range={range} stored={stored} />}
    </>
  );
}
