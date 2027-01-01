/**
 * Every calculation rule that is not fully certain lives here, one entry per rule.
 * To change a rule, change its `value`; nothing else in the engine repeats it.
 *
 * confidence:
 *   'confirmed'     seen in several examples, but still on the list of questions for a rabbi
 *   'observedOnce'  seen in a single example
 *   'assumption'    marked as a guess in the rules document
 *   'gap'           the rules document says nothing; this is a placeholder until it is decided
 *
 * `rule` points to a section of engine/rules/2-כללי-חישוב.md. `rabbi` lists question numbers from its section 11.
 */
export type Confidence = 'confirmed' | 'observedOnce' | 'assumption' | 'gap';

export interface PolicyRule<T> {
  value: T;
  confidence: Confidence;
  rule: string;
  rabbi: number[];
  note: string;
}

const rule = <T>(value: T, confidence: Confidence, ref: string, rabbi: number[], note: string): PolicyRule<T> => ({
  value,
  confidence,
  rule: ref,
  rabbi,
  note,
});

type Kind = 'onahBeinonit' | 'dayOfMonth' | 'interval' | 'fixed';

export const POLICY = {
  // --- Time and place -------------------------------------------------------------------------
  sunZenithDegrees: rule<number>(90.833, 'confirmed', '1.3', [3], 'שקיעה וזריחה לאופק במפלס הים, בלי גובה המקום'),
  boundaryMinuteStartsNextOnah: rule<boolean>(
    true, 'confirmed', '1.2', [2], 'ראייה בדקת השקיעה או הזריחה עצמה שייכת לעונה שמתחילה באותה דקה'),
  onotLocation: rule<'lastSighting' | 'sourceSighting'>(
    'lastSighting', 'observedOnce', '1.4', [4], 'כל העונות מחושבות לפי המקום של הראייה האחרונה'),

  // --- Immersion ------------------------------------------------------------------------------
  immersionBlockedOnFastNights: rule<readonly ('tishaBeav' | 'yomKippur')[]>(
    ['tishaBeav', 'yomKippur'], 'observedOnce', '2.2', [], 'אין טבילה בליל תשעה באב ובליל יום כיפור'),
  earlyHefsekAllowed: rule<boolean>(
    true, 'observedOnce', '2.1', [11], 'הפסק לפני היום המקובל נרשם אחרי אזהרה, החל מיום הראייה עצמו'),
  tishaBeavOnShabbat: rule<'observedFast' | 'ninthOfAv' | 'both'>(
    'observedFast', 'gap', '2.2', [], 'כשט׳ באב חל בשבת: נחסם הליל שבו הצום נוהג בפועל, ולא ליל ט׳'),
  immersionBlockedByKinds: rule<readonly Kind[]>(
    ['interval', 'dayOfMonth', 'onahBeinonit', 'fixed'], 'assumption', '2.2', [7],
    'טבילה נדחית מליל עונת פרישה. נבדק רק עם הפלגה, והורחב לשאר הסוגים'),
  immersionBlockedByOrZarua: rule<boolean>(false, 'observedOnce', '2.2', [7], 'ליל אור זרוע לא דוחה טבילה'),
  immersionRepeatsUntilPermitted: rule<boolean>(
    true, 'assumption', '2.2', [7], 'אם גם הלילה הבא אסור, ממשיכים עד הלילה המותר הראשון'),
  immersionAfterBirth: rule<'askRabbi' | 'usual'>(
    'askRabbi', 'gap', '2.2', [10], 'אחרי לידה או הפלה לא מוצג תאריך טבילה, והאפליקציה מפנה לרב'),

  // --- Interval -------------------------------------------------------------------------------
  maxIntervalDays: rule<number | null>(null, 'confirmed', '5.1.2', [5], 'אין תקרה לאורך ההפלגה'),
  recentIntervalsConsidered: rule<number>(
    3, 'observedOnce', '5.1.3', [],
    '"עד 3 מחזורים": רק מבין שלוש ההפלגות האחרונות. המספר נלמד משם האפשרות; גם 2 עד 6 מתאימים למקרי הבדיקה'),
  intervalUprootedAfter: rule<'itsOnah' | 'itsDay'>(
    'itsOnah', 'gap', '5.1.2', [5], 'הפלגה נעקרת כשהעונה שלה עברה, גם אם הראייה הבאה באה בהמשך אותו יום הלכתי'),

  // --- Day of the month -----------------------------------------------------------------------
  pendingEarlierDateShownWithoutCarry: rule<boolean>(
    true, 'observedOnce', '4.3', [6], 'גם בלי העברה לחודש הבא, תאריך של ראייה קודמת שעוד לא הגיע מוצג'),
  skippedDay30EndsCarry: rule<boolean>(
    true, 'confirmed', '4.2', [6], 'ל׳ בחודש שאחריו חודש חסר, "לא נוהגת": התאריך נופל ולא ממשיך לחודשים הבאים'),
  orZaruaOnPendingEarlierDate: rule<boolean>(
    true, 'gap', '4.5', [7], 'אור זרוע "המחזור האחרון": נוסף גם לתאריך של ראייה קודמת שעוד לא הגיע'),
  movedDay30ContinuesFrom: rule<'original30th' | 'firstOfMonth'>(
    'original30th', 'gap', '4.2', [6], 'ל׳ שעבר לא׳ בחודש ואז הועבר שוב: ממשיך מתאריך ל׳ המקורי'),

  // --- Fixed veset: when a pattern is recognised ------------------------------------------------
  fixedIntervalRepeats: rule<number>(3, 'confirmed', '7', [8], 'הפלגה קבועה: שלוש הפלגות שוות ברצף (ארבע ראיות)'),
  fixedIntervalNeedsSameOnah: rule<boolean>(
    true, 'observedOnce', '7.7', [8], 'הפלגות שוות בעונות מעורבות של יום ולילה לא קובעות וסת'),
  fixedIntervalFirstOnahMustMatch: rule<boolean>(
    true, 'gap', '7', [8], 'בהפלגה קבועה גם הראייה הראשונה מבין הארבע צריכה להיות באותה עונה'),
  fixedDateSightings: rule<number>(3, 'observedOnce', '7', [8], 'תאריך קבוע: שלוש ראיות באותו תאריך בחודשים עוקבים'),
  fixedWeekdaySightings: rule<number>(
    3, 'observedOnce', '7', [8], 'שבועות: שלוש ראיות באותו יום בשבוע ובאותו מספר שבועות'),
  fixedWeekdayWeeks: rule<readonly number[] | 'any'>(
    'any', 'gap', '7', [8], 'שבועות: כל מספר שבועות שווה מזוהה. נצפה רק עם 4 שבועות'),
  alternatingSightings: rule<number>(3, 'observedOnce', '7', [8], 'סירוג: שלוש ראיות באותו תאריך עברי'),
  alternatingMonths: rule<readonly number[]>([2], 'gap', '7', [8], 'סירוג: רק כל חודשיים. מרווח גדול יותר לא נבדק'),
  skippingSightings: rule<number>(3, 'observedOnce', '7', [8], 'דילוג: שלוש ראיות בתאריך עולה, התראה בלי חישוב'),
  skippingSteps: rule<readonly number[]>([1], 'gap', '7', [8], 'דילוג: רק עלייה של יום אחד בכל חודש'),
  birthBreaksPatterns: rule<boolean>(
    true, 'gap', '7', [8, 10], 'לידה או הפלה בין הראיות קוטעת את הרצף שממנו נקבע דפוס'),
  rejectionScope: rule<'sameRun' | 'forever'>(
    'sameRun', 'gap', '7.1', [8],
    'דחייה חלה על הרצף הנוכחי, ורצף חדש ומלא של אותו דפוס יישאל שוב. במסמך כתוב רק שאחרי דחייה השאלה לא חוזרת'),
  newPatternOfferedWhileActive: rule<boolean>(
    true, 'gap', '7', [8], 'כשיש קבוע פעיל והראייה האחרונה חרגה ממנו, דפוס חדש מוצע ויכול להחליף אותו'),

  // --- Fixed veset: what is shown, and when it lapses -------------------------------------------
  scheduledOccurrencesShown: rule<number>(3, 'observedOnce', '7', [8], 'שבועות וסירוג: שלוש עונות קדימה'),
  fixedDateOccurrencesShown: rule<number>(
    1, 'gap', '7', [8], 'תאריך קבוע אחרי קבלה: מוצגת רק העונה הבאה שאחרי ימי הנידה. לא נבדק מה המקור מציג'),
  shownOccurrencesRollForward: rule<boolean>(
    false, 'observedOnce', '7.8', [8],
    'שבועות וסירוג: עונה שעברה יורדת מהרשימה, ולא מתווספת במקומה עונה רביעית (נלמד ממקרה T6)'),
  matchRestartsShownOccurrences: rule<boolean>(
    true, 'gap', '7.8', [8], 'ראייה בעונת הקבוע מתחילה רשימה חדשה של שלוש עונות'),
  scheduleContinuesAfterShown: rule<boolean>(
    true, 'assumption', '7.8', [8], 'אחרי שכל העונות שהוצגו עברו, ממשיכים לעונות הבאות באותו קצב'),
  dormantAfterEmptyPasses: rule<number>(3, 'observedOnce', '7.3', [8], 'הצעה להפוך לרדום אחרי שהעונה עברה 3 פעמים'),
  earlySightingIsNotAPass: rule<boolean>(
    true, 'observedOnce', '7.3', [8], 'מחזור שבו הראייה הקדימה את יום הקבוע לא נספר'),
  keepActiveAsksAgain: rule<'nextPass' | 'afterFullCount'>(
    'nextPass', 'gap', '7.3', [8],
    'אחרי "להשאיר פעיל", השאלה חוזרת כשהעונה עוברת ריקה פעם נוספת, ובסירוג אחרי כל ראייה נוספת מחוץ לדפוס'),
  alternatingUprootAfterDeviations: rule<number>(
    2, 'observedOnce', '7.5', [8], 'סירוג: הצעת עקירה אחרי שתי ראיות מחוץ לדפוס'),
  allSightingsReturnAfterFixedEnds: rule<boolean>(
    true, 'gap', '7.4', [8], 'קבוע רדום או מחוק: גם ראיות שלפני הקבוע חוזרות להשפיע'),
  matchesToOfferRevival: rule<number>(1, 'observedOnce', '7.4', [8], 'ראייה אחת שתואמת לקבוע רדום מציעה להחזיר אותו'),
  onahBeinonitWithActiveFixed: rule<boolean>(
    false, 'confirmed', '3.4', [9], 'כשיש וסת קבוע פעיל אין עונה בינונית, גם אחרי ראייה חריגה'),
  ordinaryVesatotStayAfterReturnToFixed: rule<boolean>(
    true, 'gap', '7.2', [8, 9], 'ראייה חריגה ואחריה ראייה בעונת הקבוע: רק הווסתות מהראייה החריגה נשארות, עד שהן נעקרות'),

  // --- Birth, ovulation -------------------------------------------------------------------------
  birthCancelsInterval: rule<boolean>(true, 'confirmed', '5.1.5', [10], 'אחרי לידה או הפלה אין הפלגה מהראייה הקודמת'),
  birthClearsEarlierVesatot: rule<boolean>(
    true, 'confirmed', '5.1.5', [10],
    'אחרי לידה או הפלה הווסתות הרגילות נמנות רק מהראייה שאחריה. לא כתוב בכללים; נלמד ממקרי הבדיקה V2, T1, T2, K5'),
  birthKeepsActiveFixed: rule<boolean>(
    true, 'observedOnce', '7', [10], 'וסת קבוע פעיל נשאר פעיל אחרי לידה או הפלה. לא כתוב בכללים; נלמד ממקרי הבדיקה'),
  ovulationMinIntervalDays: rule<number>(18, 'observedOnce', '2.4', [], 'ביוץ משוער מוצג רק כשההפלגה היא 18 יום ומעלה'),
} as const;

export type PolicyKey = keyof typeof POLICY;

/** Rules worth showing to the owner and to a rabbi, in file order. */
export function openRules(): { key: PolicyKey; rule: PolicyRule<unknown> }[] {
  return (Object.keys(POLICY) as PolicyKey[]).map((key) => ({ key, rule: POLICY[key] as PolicyRule<unknown> }));
}
