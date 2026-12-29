import { defineStrings } from '../index.ts';

/** What is written in files, printed pages and messages that the user sends. */
export const exportStrings = defineStrings({
  he: {
    historyTitle: 'היסטוריית ראיות', summaryTitle: 'סיכום לרב', created: 'הופק ב-{date}', range: 'ראיות מ-{from} עד {to}',
    unchecked: 'העונות חושבו באפליקציה שרב עוד לא בדק. אין להסתמך עליהן בלי בירור.',
    colDate: 'תחילת ראייה', colHebrew: 'תאריך עברי', colWeekday: 'יום בשבוע', colPlace: 'מקום',
    customTitle: 'המנהג וההגדרות', customName: 'מנהג', sightingsTitle: 'ראיות', expectedTitle: 'עונות שהאפליקציה מחשבת', fixedTitle: 'וסת קבוע',
    questionsTitle: 'שאלות פתוחות', noFixed: 'לא נקבע', none: 'אין', openRules: 'כללים שמחכים לאישור רב',
    partnerTitle: 'עדכון', partnerImmersion: '{word}: {date}, אחרי צאת הכוכבים', partnerHefsek: '{word}: אפשרי מ-{date}', partnerOnah: '{word}: {span}',
  },
  en: {
    historyTitle: 'History of sightings', summaryTitle: 'Summary for a rabbi', created: 'Made on {date}', range: 'Sightings from {from} to {to}',
    unchecked: 'The onot were calculated by an app that no rabbi has checked yet. Do not rely on them without asking.',
    colDate: 'Sighting began', colHebrew: 'Hebrew date', colWeekday: 'Weekday', colPlace: 'Place',
    customTitle: 'Custom and settings', customName: 'Custom', sightingsTitle: 'Sightings', expectedTitle: 'Onot calculated by the app', fixedTitle: 'Fixed veset',
    questionsTitle: 'Open questions', noFixed: 'Not established', none: 'None', openRules: 'Rules waiting for a rabbi’s approval',
    partnerTitle: 'Update', partnerImmersion: '{word}: {date}, after nightfall', partnerHefsek: '{word}: possible from {date}', partnerOnah: '{word}: {span}',
  },
  fr: {
    historyTitle: 'Historique', summaryTitle: 'Résumé pour un rabbin', created: 'Établi le {date}', range: 'Du {from} au {to}',
    unchecked: 'Les onot ont été calculées par une application qu’aucun rabbin n’a encore vérifiée. Ne vous y fiez pas sans demander.',
    colDate: 'Début des règles', colHebrew: 'Date hébraïque', colWeekday: 'Jour de la semaine', colPlace: 'Lieu',
    customTitle: 'Coutume et réglages', customName: 'Coutume', sightingsTitle: 'Débuts de règles', expectedTitle: 'Onot calculées par l’application', fixedTitle: 'Veset fixe',
    questionsTitle: 'Questions ouvertes', noFixed: 'Non établi', none: 'Aucune', openRules: 'Règles en attente de l’accord d’un rabbin',
    partnerTitle: 'Information', partnerImmersion: '{word} : {date}, après la sortie des étoiles', partnerHefsek: '{word} : possible à partir du {date}', partnerOnah: '{word} : {span}',
  },
  es: {
    historyTitle: 'Historial', summaryTitle: 'Resumen para un rabino', created: 'Hecho el {date}', range: 'Del {from} al {to}',
    unchecked: 'Las onot las calculó una aplicación que ningún rabino ha revisado todavía. No se base en ellas sin consultar.',
    colDate: 'Inicio del sangrado', colHebrew: 'Fecha hebrea', colWeekday: 'Día de la semana', colPlace: 'Lugar',
    customTitle: 'Costumbre y ajustes', customName: 'Costumbre', sightingsTitle: 'Sangrados', expectedTitle: 'Onot que calcula la aplicación', fixedTitle: 'Véset fijo',
    questionsTitle: 'Preguntas abiertas', noFixed: 'No establecido', none: 'Ninguna', openRules: 'Reglas pendientes de la aprobación de un rabino',
    partnerTitle: 'Aviso', partnerImmersion: '{word}: {date}, después de la salida de las estrellas', partnerHefsek: '{word}: posible desde el {date}', partnerOnah: '{word}: {span}',
  },
  ru: {
    historyTitle: 'История записей', summaryTitle: 'Сводка для раввина', created: 'Составлено {date}', range: 'Записи с {from} по {to}',
    unchecked: 'Онот рассчитаны приложением, которое раввин ещё не проверил. Не полагайтесь на них, не спросив.',
    colDate: 'Начало кровотечения', colHebrew: 'Еврейская дата', colWeekday: 'День недели', colPlace: 'Место',
    customTitle: 'Обычай и настройки', customName: 'Обычай', sightingsTitle: 'Записи', expectedTitle: 'Онот, рассчитанные приложением', fixedTitle: 'Постоянный весет',
    questionsTitle: 'Открытые вопросы', noFixed: 'Не установлен', none: 'Нет', openRules: 'Правила, которые ждут одобрения раввина',
    partnerTitle: 'Сообщение', partnerImmersion: '{word}: {date}, после выхода звёзд', partnerHefsek: '{word}: можно с {date}', partnerOnah: '{word}: {span}',
  },
});
