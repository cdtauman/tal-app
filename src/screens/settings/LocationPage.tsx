import { useState } from 'preact/hooks';
import type { GeoLocation } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { samePlace } from '../../data/cities.ts';
import { texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { Button, confirmAction, Empty, Notice, Page, Row, Section, toast } from '../../ui/kit.tsx';
import { LocationPicker } from './LocationPicker.tsx';
import { coordinatesText, sunLine } from './parts.tsx';

const RECENT_KEPT = 6;

export const withRecent = (place: GeoLocation, recent: readonly GeoLocation[]): GeoLocation[] =>
  [place, ...recent.filter((l) => !samePlace(l, place))].slice(0, RECENT_KEPT);

export function PlaceCard({ place, unsaved }: { place: GeoLocation; unsaved?: boolean }) {
  const t = texts(locationStrings);
  const sun = sunLine(place);
  return (
    <div class="card">
      {unsaved && <span class="badge">{t.unsaved}</span>}
      <h3>{place.name}</h3>
      <dl class="facts">
        <div><dt>{t.coordinates}</dt><dd class="num">{coordinatesText(place)}</dd></div>
        <div><dt>{t.zone}</dt><dd>{place.tz}</dd></div>
      </dl>
      {sun && <p class="num">{sun}</p>}
    </div>
  );
}

export function LocationPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { location, recentLocations } = store.settings;
  const t = texts(locationStrings);
  const c = texts(common);
  const [pending, setPending] = useState<GeoLocation | null>(null);
  const [picking, setPicking] = useState(false);
  const others = recentLocations.filter((l) => !samePlace(l, location));

  const save = (): void => {
    if (!pending) return;
    store.updateSettings({ location: pending, recentLocations: withRecent(pending, withRecent(location, recentLocations)) });
    setPending(null);
    toast(c.saved);
  };
  const leave = async (): Promise<void> => {
    if (!pending || await confirmAction({ title: t.leaveTitle, body: <p>{t.leaveBody}</p>, confirm: t.leave, cancel: t.stay })) onBack();
  };
  return (
    <Page
      title={t.pageTitle} onBack={() => void leave()}
      footer={pending && (
        <>
          <Button kind="primary" onClick={save}>{c.save}</Button>
          <Button onClick={() => setPending(null)}>{c.cancel}</Button>
        </>
      )}
    >
      {pending && (
        <div class="stack">
          <PlaceCard place={pending} unsaved />
          <p class="hint">{t.unsavedHint}</p>
        </div>
      )}
      <Section title={t.current}>
        <PlaceCard place={location} />
        <Button icon="search" onClick={() => setPicking(true)}>{t.change}</Button>
      </Section>
      <Section title={t.recent}>
        {others.length === 0 && <Empty>{t.noRecent}</Empty>}
        {others.length > 0 && (
          <>
            <div class="rows">
              {others.map((l) => (
                <Row key={`${l.name}|${l.lat}|${l.lon}`} title={l.name} value={coordinatesText(l)} onClick={() => setPending(l)} />
              ))}
            </div>
            <Button kind="plain" onClick={() => store.updateSettings({ recentLocations: [] })}>{t.clearRecent}</Button>
          </>
        )}
      </Section>
      <Notice><p><strong>{t.ruleTitle}</strong></p><p>{t.rule}</p></Notice>
      {picking && (
        <LocationPicker
          value={pending ?? location} recent={others} onClose={() => setPicking(false)}
          onPick={(l) => {
            setPending(samePlace(l, location) && l.name === location.name ? null : l);
            setPicking(false);
          }}
        />
      )}
    </Page>
  );
}
