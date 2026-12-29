/** Choosing a place: search, main cities, recent places, the phone's position, or by hand. Works offline. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { hasSunTimesAllYear, isKnownTimeZone, type GeoLocation } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import {
  countryName, cityName, loadCities, MAIN_CITIES, nearestCity, searchCities, toLocation, type City,
} from '../../data/cities.ts';
import { fill, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { Icon } from '../../ui/icons.tsx';
import { Button, Empty, Field, Notice, Page, revealError, Row, Section, Select, Sheet } from '../../ui/kit.tsx';
import { Fold, sunLine } from './parts.tsx';

interface Props {
  /** Null when no place was chosen yet, on the first run. */
  value: GeoLocation | null;
  recent: readonly GeoLocation[];
  /** Called once, with a place that has sunrise and sunset all year. The parent then closes the picker. */
  onPick: (l: GeoLocation) => void;
  onClose: () => void;
}

export function LocationPicker({ value, recent, onPick, onClose }: Props) {
  const store = useStore();
  const lang = store.settings.language;
  const t = texts(locationStrings);
  const [cities, setCities] = useState<readonly City[] | null>(null);
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  /** The name of a place that was refused because the sun does not set or rise there on some days. */
  const [polar, setPolar] = useState<string | null>(null);
  const [gps, setGps] = useState<'idle' | 'working' | 'failed'>('idle');

  useEffect(() => {
    let mounted = true;
    void loadCities().then((list) => mounted && setCities(list));
    return () => {
      mounted = false;
    };
  }, []);
  const found = useMemo(() => searchCities(cities ?? MAIN_CITIES, query), [cities, query]);
  const countries = useMemo(() => [...new Set(MAIN_CITIES.map((c) => c.country))], []);

  const pick = (l: GeoLocation): void => (hasSunTimesAllYear(l) ? onPick(l) : setPolar(l.name));

  const locate = async (): Promise<void> => {
    setGps('working');
    try {
      const { lat, lon } = await store.platform.currentPosition();
      const near = nearestCity(await loadCities(), lat, lon);
      if (!near) throw new Error('No cities');
      setGps('idle');
      const round = (n: number): number => Math.round(n * 1000) / 1000;
      pick({ name: cityName(near.city, lang), lat: round(lat), lon: round(lon), tz: near.city.tz });
    } catch {
      setGps('failed');
      revealError();
    }
  };

  const cityRow = (c: City, withCountry: boolean) => (
    <Row
      key={`${c.latin}|${c.country}|${c.lat}|${c.lon}`} title={cityName(c, lang)}
      {...(withCountry ? { value: countryName(c.country, lang) } : {})} onClick={() => pick(toLocation(c, lang))}
    />
  );
  return (
    <Page title={t.pickTitle} onBack={onClose}>
      <Field
        label={t.search} hint={t.searchHint} type="search" autocomplete="off" value={query}
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      {query.trim() ? (
        <Section title={t.results}>
          {found.length > 0 && <div class="rows">{found.map((c) => cityRow(c, true))}</div>}
          {found.length === 0 && <Empty>{cities ? t.noResults : t.loadingList}</Empty>}
        </Section>
      ) : (
        <>
          {value && (
            <div class="place-now">
              <Icon name="pin" />
              <p><span class="hint">{t.current}</span><strong>{value.name}</strong></p>
            </div>
          )}
          <div class="button-row">
            <Button icon="pin" disabled={gps === 'working'} onClick={() => void locate()}>
              {gps === 'working' ? t.gpsWorking : t.useGps}
            </Button>
            <Button icon="pencil" onClick={() => setManual(true)}>{t.manual}</Button>
          </div>
          {gps === 'failed' && <Notice tone="warning" alert>{t.gpsFailed}</Notice>}
          {recent.length > 0 && (
            <Section title={t.recent}>
              <div class="rows">
                {recent.map((l) => (
                  <Row key={`${l.name}|${l.lat}|${l.lon}`} title={l.name} onClick={() => pick(l)} />
                ))}
              </div>
            </Section>
          )}
          <Section title={t.mainCities}>
            <div class="rows">
              {countries.map((code) => (
                <Fold
                  key={code} title={countryName(code, lang)} open={country === code}
                  onToggle={() => setCountry(country === code ? null : code)}
                >
                  {MAIN_CITIES.filter((c) => c.country === code).map((c) => cityRow(c, false))}
                </Fold>
              ))}
            </div>
          </Section>
        </>
      )}
      {manual && <ManualPlace onClose={() => setManual(false)} onDone={pick} />}
      {polar !== null && (
        <Sheet
          title={t.polarTitle} onClose={() => setPolar(null)}
          footer={<Button kind="primary" onClick={() => setPolar(null)}>{texts(common).close}</Button>}
        >
          <p>{fill(t.polarBody, { name: polar })}</p>
        </Sheet>
      )}
    </Page>
  );
}

const degrees = (text: string, limit: number): number | null => {
  const value = Number(text.trim().replace(',', '.').replace('−', '-'));
  return text.trim() !== '' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
};

function ManualPlace({ onClose, onDone }: { onClose: () => void; onDone: (l: GeoLocation) => void }) {
  const t = texts(locationStrings);
  const phoneZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = useMemo(() => [...new Set([phoneZone, 'Asia/Jerusalem', ...Intl.supportedValuesOf('timeZone')])].filter(isKnownTimeZone), []);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [tz, setTz] = useState(zones[0]!);
  const [checked, setChecked] = useState(false);

  const latitude = degrees(lat, 90);
  const longitude = degrees(lon, 180);
  const place = latitude !== null && longitude !== null ? { name: name.trim(), lat: latitude, lon: longitude, tz } : null;
  const sun = place && sunLine(place);
  const submit = (e: Event): void => {
    e.preventDefault();
    setChecked(true);
    if (place?.name) onDone(place);
    else revealError();
  };
  return (
    <Page title={t.manualTitle} onBack={onClose}>
      <form class="form" onSubmit={submit}>
        <Field
          label={texts(common).name} value={name} onInput={(e) => setName(e.currentTarget.value)}
          {...(checked && !name.trim() ? { error: t.nameMissing } : {})}
        />
        <Field
          label={t.latitude} hint={t.latitudeHint} dir="ltr" autocomplete="off" value={lat}
          onInput={(e) => setLat(e.currentTarget.value)} {...(checked && latitude === null ? { error: t.badLatitude } : {})}
        />
        <Field
          label={t.longitude} hint={t.longitudeHint} dir="ltr" autocomplete="off" value={lon}
          onInput={(e) => setLon(e.currentTarget.value)} {...(checked && longitude === null ? { error: t.badLongitude } : {})}
        />
        <Select label={t.zone} options={zones.map((z) => ({ value: z, label: z }))} value={tz} onChange={setTz} />
        {sun && <Notice><p><strong>{sun}</strong></p><p>{t.sunCheck}</p></Notice>}
        <Button kind="primary" type="submit">{t.useThis}</Button>
      </form>
    </Page>
  );
}
