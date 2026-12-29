import { useState } from 'preact/hooks';
import type { GeoLocation } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { samePlace } from '../../data/cities.ts';
import { texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { Button, confirmAction, More, Page, Row, Section, toast } from '../../ui/kit.tsx';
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
      {sun && <p class="num">{sun}</p>}
      <More title={texts(common).how}>
        <dl class="facts">
          <div><dt>{t.coordinates}</dt><dd class="num">{coordinatesText(place)}</dd></div>
          <div><dt>{t.zone}</dt><dd>{place.tz}</dd></div>
        </dl>
      </More>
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
      {pending && <PlaceCard place={pending} unsaved />}
      <Section title={t.current} hint={t.rule}>
        <PlaceCard place={location} />
        <Button icon="search" onClick={() => setPicking(true)}>{t.change}</Button>
      </Section>
      {others.length > 0 && (
        <Section title={t.recent}>
          <div class="rows">
            {others.map((l) => <Row key={`${l.name}|${l.lat}|${l.lon}`} title={l.name} onClick={() => setPending(l)} />)}
          </div>
          <Button kind="plain" onClick={() => store.updateSettings({ recentLocations: [] })}>{t.clearRecent}</Button>
        </Section>
      )}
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
