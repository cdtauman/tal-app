/**
 * The preparation list for immersion, all of it in this file: ids, order and texts.
 * It was written for this app and is not a ruling. The ids are saved in the user's data, so a changed text keeps its id.
 */
import type { Lang } from '../core/model.ts';

/** True only after a rabbi has approved the list below. Until then a notice stands above it. */
export const CHECKLIST_APPROVED = false;

type InEveryLanguage = Record<Lang, string>;

export interface ChecklistItem {
  id: string;
  text: InEveryLanguage;
}
export interface ChecklistGroup {
  id: string;
  title: InEveryLanguage;
  items: readonly ChecklistItem[];
}

export const CHECKLIST: readonly ChecklistGroup[] = [
  {
    id: 'jewellery',
    title: {
      he: 'תכשיטים ואיפור', en: 'Jewellery and make-up', fr: 'Bijoux et maquillage', es: 'Joyas y maquillaje', ru: 'Украшения и макияж',
    },
    items: [
      {
        id: 'jewellery-off',
        text: {
          he: 'להוריד טבעות, עגילים, שרשראות, צמידים ושעון. אם יש תכשיט שלא יורד, לשאול רב מראש.',
          en: 'Take off rings, earrings, necklaces, bracelets and a watch. If something will not come off, ask a rabbi ahead of time.',
          fr: 'Retirer bagues, boucles d’oreilles, colliers, bracelets et montre. Si un bijou ne s’enlève pas, demander à un rabbin à l’avance.',
          es: 'Quitarse anillos, pendientes, collares, pulseras y reloj. Si alguna joya no sale, preguntar a un rabino con antelación.',
          ru: 'Снять кольца, серьги, цепочки, браслеты и часы. Если что-то не снимается, заранее спросить раввина.',
        },
      },
      {
        id: 'makeup-off',
        text: {
          he: 'להסיר איפור, גם עמיד במים, ולבדוק במראה שלא נשאר.',
          en: 'Remove make-up, waterproof kinds too, and check in a mirror that none is left.',
          fr: 'Enlever le maquillage, même résistant à l’eau, et vérifier dans un miroir qu’il n’en reste pas.',
          es: 'Quitar el maquillaje, también el resistente al agua, y mirar en un espejo que no quede nada.',
          ru: 'Снять макияж, в том числе водостойкий, и проверить перед зеркалом, что ничего не осталось.',
        },
      },
    ],
  },
  {
    id: 'body',
    title: { he: 'כל הגוף', en: 'Whole body', fr: 'Tout le corps', es: 'Todo el cuerpo', ru: 'Всё тело' },
    items: [
      {
        id: 'body-wash',
        text: {
          he: 'להתרחץ בנחת במים חמים, ולשטוף היטב את הסבון.',
          en: 'Take an unhurried warm bath or shower, and rinse off all the soap.',
          fr: 'Prendre sans se presser un bain ou une douche chaude, et bien rincer le savon.',
          es: 'Bañarse o ducharse con calma en agua caliente y aclarar bien el jabón.',
          ru: 'Не спеша вымыться в тёплой воде и хорошо смыть мыло.',
        },
      },
      {
        id: 'body-folds',
        text: {
          he: 'לנקות ולבדוק מקומות שקל לשכוח: טבור, בתי שחי, קפלי עור, מאחורי הברכיים.',
          en: 'Clean and check the places that are easy to forget: navel, armpits, skin folds, behind the knees.',
          fr: 'Nettoyer et vérifier les endroits qu’on oublie : nombril, aisselles, plis de la peau, arrière des genoux.',
          es: 'Limpiar y revisar los lugares que se olvidan: ombligo, axilas, pliegues de la piel, detrás de las rodillas.',
          ru: 'Вымыть и проверить места, о которых легко забыть: пупок, подмышки, складки кожи, под коленями.',
        },
      },
      {
        id: 'body-look',
        text: {
          he: 'לעבור על כל הגוף במבט ובמגע, ולהיעזר במראה בשביל הגב.',
          en: 'Go over the whole body by eye and by touch, with a mirror for the back.',
          fr: 'Passer tout le corps en revue, des yeux et de la main, avec un miroir pour le dos.',
          es: 'Repasar todo el cuerpo con la vista y con la mano, y usar un espejo para la espalda.',
          ru: 'Осмотреть и ощупать всё тело, а спину проверить с помощью зеркала.',
        },
      },
    ],
  },
  {
    id: 'bodyHair',
    title: { he: 'שיער גוף', en: 'Body hair', fr: 'Poils du corps', es: 'Vello corporal', ru: 'Волосы на теле' },
    items: [
      {
        id: 'bodyHair-remove',
        text: {
          he: 'אם יש שיער שרגילים להוריד, להוריד אותו מוקדם ולא ברגע האחרון.',
          en: 'If there is hair that is usually removed, do it early and not at the last minute.',
          fr: 'S’il y a des poils habituellement enlevés, le faire tôt et non au dernier moment.',
          es: 'Si hay vello que se suele quitar, hacerlo con tiempo y no a última hora.',
          ru: 'Если какие-то волосы обычно удаляют, сделать это заранее, а не в последнюю минуту.',
        },
      },
      {
        id: 'bodyHair-rinse',
        text: {
          he: 'לשטוף שערות שנשרו ונדבקו לעור, ושאריות של קרם או שעווה.',
          en: 'Rinse away loose hairs that stick to the skin, and any traces of cream or wax.',
          fr: 'Rincer les poils tombés qui collent à la peau, et les restes de crème ou de cire.',
          es: 'Aclarar los pelos sueltos pegados a la piel y los restos de crema o cera.',
          ru: 'Смыть выпавшие волоски, прилипшие к коже, и остатки крема или воска.',
        },
      },
    ],
  },
  {
    id: 'mouth',
    title: { he: 'שיניים ופה', en: 'Teeth and mouth', fr: 'Dents et bouche', es: 'Dientes y boca', ru: 'Зубы и рот' },
    items: [
      {
        id: 'mouth-brush',
        text: {
          he: 'לצחצח שיניים ולעבור בחוט דנטלי בין כולן.',
          en: 'Brush the teeth and floss between all of them.',
          fr: 'Se brosser les dents et passer du fil dentaire entre toutes.',
          es: 'Cepillarse los dientes y pasar hilo dental entre todos.',
          ru: 'Почистить зубы и пройти зубной нитью между всеми.',
        },
      },
      {
        id: 'mouth-rinse',
        text: {
          he: 'לשטוף את הפה, ולבדוק עם הלשון ובמראה שלא נשאר אוכל.',
          en: 'Rinse the mouth, and check with the tongue and in a mirror that no food is left.',
          fr: 'Se rincer la bouche, et vérifier avec la langue et dans un miroir qu’il ne reste pas de nourriture.',
          es: 'Enjuagarse la boca y comprobar con la lengua y en un espejo que no queden restos de comida.',
          ru: 'Прополоскать рот и проверить языком и перед зеркалом, что не осталось еды.',
        },
      },
      {
        id: 'mouth-removable',
        text: {
          he: 'להוציא כל דבר שיוצא מהפה: פלטה, קשתית שקופה, שן תותבת.',
          en: 'Take out anything removable: a retainer, clear aligners, a false tooth.',
          fr: 'Retirer tout ce qui s’enlève : appareil, gouttière, fausse dent.',
          es: 'Quitar todo lo que se pueda sacar: retenedor, alineadores, dientes postizos.',
          ru: 'Вынуть всё съёмное: пластинку, прозрачные капы, съёмный протез.',
        },
      },
      {
        id: 'mouth-dental',
        text: {
          he: 'יש סתימה זמנית, כתר זמני, גשר קבוע ליישור או טיפול באמצע? לשאול רב מראש.',
          en: 'A temporary filling, a temporary crown, fixed braces or unfinished treatment? Ask a rabbi ahead of time.',
          fr: 'Un plombage provisoire, une couronne provisoire, un appareil fixe ou des soins en cours ? Demander à un rabbin à l’avance.',
          es: '¿Un empaste provisional, una corona provisional, aparato fijo o un tratamiento a medias? Preguntar a un rabino con antelación.',
          ru: 'Временная пломба, временная коронка, брекеты или незаконченное лечение? Заранее спросить раввина.',
        },
      },
    ],
  },
  {
    id: 'nails',
    title: { he: 'ציפורניים', en: 'Nails', fr: 'Ongles', es: 'Uñas', ru: 'Ногти' },
    items: [
      {
        id: 'nails-trim',
        text: {
          he: 'לסדר את הציפורניים בידיים וברגליים כמו שלמדת, ולהחליק קצוות שבורים.',
          en: 'Do the fingernails and toenails the way you were taught, and smooth any broken edges.',
          fr: 'Soigner les ongles des mains et des pieds comme on vous l’a appris, et limer les bords cassés.',
          es: 'Arreglar las uñas de manos y pies como le enseñaron y limar los bordes rotos.',
          ru: 'Привести в порядок ногти на руках и ногах так, как вас учили, и подпилить сломанные края.',
        },
      },
      {
        id: 'nails-clean',
        text: {
          he: 'לנקות מתחת לציפורניים וסביבן.',
          en: 'Clean under and around the nails.',
          fr: 'Nettoyer sous les ongles et autour.',
          es: 'Limpiar debajo y alrededor de las uñas.',
          ru: 'Вычистить под ногтями и вокруг них.',
        },
      },
      {
        id: 'nails-polish',
        text: {
          he: 'להסיר לק. אם יש ג׳ל, בנייה או לק שלא יורד, לשאול רב מראש.',
          en: 'Remove nail polish. For gel, extensions or polish that will not come off, ask a rabbi ahead of time.',
          fr: 'Enlever le vernis. Pour du gel, des faux ongles ou un vernis qui ne part pas, demander à un rabbin à l’avance.',
          es: 'Quitar el esmalte. Si hay gel, uñas postizas o esmalte que no sale, preguntar a un rabino con antelación.',
          ru: 'Снять лак. Если есть гель, наращённые ногти или лак, который не сходит, заранее спросить раввина.',
        },
      },
    ],
  },
  {
    id: 'face',
    title: { he: 'אוזניים, אף ועיניים', en: 'Ears, nose and eyes', fr: 'Oreilles, nez et yeux', es: 'Oídos, nariz y ojos', ru: 'Уши, нос и глаза' },
    items: [
      {
        id: 'ears-clean',
        text: {
          he: 'לנקות את האוזן מבחוץ, מאחוריה ואת חורי העגילים.',
          en: 'Clean the outer ear, behind it, and the earring holes.',
          fr: 'Nettoyer l’extérieur de l’oreille, l’arrière et les trous des boucles.',
          es: 'Limpiar la oreja por fuera, por detrás y los agujeros de los pendientes.',
          ru: 'Вымыть ухо снаружи, за ухом и проколы от серёжек.',
        },
      },
      {
        id: 'nose-clean',
        text: {
          he: 'לקנח את האף ולנקות בעדינות את הנחיריים.',
          en: 'Blow the nose and gently clean the nostrils.',
          fr: 'Se moucher et nettoyer doucement les narines.',
          es: 'Sonarse la nariz y limpiar con cuidado las fosas nasales.',
          ru: 'Высморкаться и осторожно прочистить ноздри.',
        },
      },
      {
        id: 'eyes-lenses',
        text: {
          he: 'להוציא עדשות מגע, ולהביא קופסה בשבילן.',
          en: 'Take out contact lenses, and bring a case for them.',
          fr: 'Retirer les lentilles de contact, et prévoir leur étui.',
          es: 'Quitarse las lentillas y llevar su estuche.',
          ru: 'Снять контактные линзы и взять для них контейнер.',
        },
      },
      {
        id: 'eyes-clean',
        text: {
          he: 'לנקות את זוויות העיניים ואת הריסים.',
          en: 'Clean the corners of the eyes and the lashes.',
          fr: 'Nettoyer le coin des yeux et les cils.',
          es: 'Limpiar las comisuras de los ojos y las pestañas.',
          ru: 'Очистить уголки глаз и ресницы.',
        },
      },
    ],
  },
  {
    id: 'skin',
    title: { he: 'עור', en: 'Skin', fr: 'Peau', es: 'Piel', ru: 'Кожа' },
    items: [
      {
        id: 'skin-stains',
        text: {
          he: 'לנקות כתמים של עט, צבע, דבק או קרם.',
          en: 'Clean off marks of ink, paint, glue or cream.',
          fr: 'Enlever les traces d’encre, de peinture, de colle ou de crème.',
          es: 'Limpiar manchas de tinta, pintura, pegamento o crema.',
          ru: 'Отмыть следы ручки, краски, клея или крема.',
        },
      },
      {
        id: 'skin-plaster',
        text: {
          he: 'להוריד פלסטרים ואת הדבק שנשאר. אם יש פלסטר או מדבקה שצריך להשאיר, לשאול רב מראש.',
          en: 'Take off plasters and the glue they leave. If a plaster or patch has to stay on, ask a rabbi ahead of time.',
          fr: 'Retirer les pansements et leur colle. Si un pansement ou un patch doit rester, demander à un rabbin à l’avance.',
          es: 'Quitar las tiritas y el pegamento que dejan. Si una tirita o un parche debe quedarse, preguntar a un rabino con antelación.',
          ru: 'Снять пластыри и остатки клея. Если пластырь нельзя снимать, заранее спросить раввина.',
        },
      },
      {
        id: 'skin-wounds',
        text: {
          he: 'יש תפרים, פצע, גלד או עור מתקלף? לשאול רב מראש, ולא למשוך בכוח.',
          en: 'Stitches, a wound, a scab or peeling skin? Ask a rabbi ahead of time, and do not pull at it.',
          fr: 'Des points de suture, une plaie, une croûte ou une peau qui pèle ? Demander à un rabbin à l’avance, et ne pas tirer dessus.',
          es: '¿Puntos, una herida, una costra o piel que se pela? Preguntar a un rabino con antelación y no tirar de ella.',
          ru: 'Швы, рана, корочка или шелушение? Заранее спросить раввина и не сдирать.',
        },
      },
    ],
  },
  {
    id: 'hair',
    title: { he: 'שיער הראש', en: 'Hair', fr: 'Cheveux', es: 'Cabello', ru: 'Волосы на голове' },
    items: [
      {
        id: 'hair-wash',
        text: {
          he: 'לחפוף את השיער ולשטוף היטב את השמפו.',
          en: 'Wash the hair and rinse out all the shampoo.',
          fr: 'Se laver les cheveux et bien rincer le shampooing.',
          es: 'Lavarse el pelo y aclarar bien el champú.',
          ru: 'Вымыть волосы и хорошо смыть шампунь.',
        },
      },
      {
        id: 'hair-comb',
        text: {
          he: 'להוציא גומיות וסיכות, ולסרק עד שאין קשרים.',
          en: 'Take out bands and pins, and comb until there are no knots.',
          fr: 'Retirer élastiques et épingles, et peigner jusqu’à ce qu’il n’y ait plus de nœuds.',
          es: 'Quitar gomas y horquillas, y peinar hasta que no queden nudos.',
          ru: 'Снять резинки и заколки и расчесать волосы, чтобы не было узелков.',
        },
      },
    ],
  },
  {
    id: 'feet',
    title: { he: 'רגליים', en: 'Feet', fr: 'Pieds', es: 'Pies', ru: 'Ноги' },
    items: [
      {
        id: 'feet-toes',
        text: {
          he: 'לנקות בין האצבעות, גם סיבים של גרביים.',
          en: 'Clean between the toes, sock fluff too.',
          fr: 'Nettoyer entre les orteils, y compris les peluches de chaussettes.',
          es: 'Limpiar entre los dedos, también las pelusas de los calcetines.',
          ru: 'Вымыть между пальцами, убрать и ворсинки от носков.',
        },
      },
      {
        id: 'feet-soles',
        text: {
          he: 'לשפשף את כפות הרגליים והעקבים, ולבדוק אותן שוב לפני הכניסה למים.',
          en: 'Scrub the soles and heels, and look at them again before going into the water.',
          fr: 'Frotter la plante des pieds et les talons, et les revoir avant d’entrer dans l’eau.',
          es: 'Frotar las plantas y los talones, y mirarlos otra vez antes de entrar en el agua.',
          ru: 'Потереть подошвы и пятки и ещё раз осмотреть их перед входом в воду.',
        },
      },
    ],
  },
];

/** Finished items among `items`. Saved ids that are no longer in the list do not count. */
export const countDone = (items: readonly ChecklistItem[], done: readonly string[]): number =>
  items.filter((i) => done.includes(i.id)).length;
