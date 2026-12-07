/**
 * What the component preview shows (roadmap P2-04): made-up products and
 * sentences in each language of the interface, so that the lengths on
 * screen are the ones people will read. Nothing here is real data, and
 * none of it is in the catalogs: it is not the product's copy.
 */
import type { Locale } from '@compass/i18n';

export interface SampleProduct {
  name: string;
  /** The same product in the second language of a two-language account. */
  second: string;
  unit: string;
  /** What is weighed steps by 0.5, what is counted by 1. */
  step: number;
  qty: number;
  last: string;
  price: string;
}

export interface Samples {
  /** The preview's own headings and switches. */
  chrome: {
    title: string;
    intro: string;
    language: string;
    theme: string;
    light: string;
    dark: string;
    sizes: string;
    sizesA: string;
    sizesB: string;
    view: string;
    parts: string;
    screen: string;
    close: string;
    type: string;
    numbers: string;
    rows: string;
    stepper: string;
    flags: string;
    unsynced: string;
    states: string;
    buttons: string;
    loading: string;
    empty: string;
    offline: string;
    failed: string;
  };
  /** One line per size of the scale, saying what it is for. */
  scale: Record<'hero' | 'head' | 'num' | 'title' | 'body' | 'sub' | 'min' | 'bar', string>;
  store: string;
  currency: string;
  lastLabel: (qty: string, unit: string) => string;
  more: (qty: string, unit: string) => string;
  short: (qty: string, unit: string) => string;
  priceChanged: string;
  notBought: string;
  total: string;
  submit: (n: number) => string;
  saveDraft: string;
  cannot: string;
  cannotWhy: string;
  emptyTitle: string;
  emptyBody: string;
  emptyAction: string;
  products: SampleProduct[];
}

const p = (
  name: string,
  second: string,
  unit: string,
  step: number,
  qty: number,
  last: string,
  price: string,
): SampleProduct => ({ name, second, unit, step, qty, last, price });

const zh: Samples = {
  chrome: {
    title: '组件预览',
    intro: '新版界面的字号、控件和四种状态。数据都是编的。',
    language: '语言',
    theme: '外观',
    light: '浅色',
    dark: '深色',
    sizes: '字号',
    sizesA: '建议（正文 16）',
    sizesB: '小一级（正文 15）',
    view: '看什么',
    parts: '组件',
    screen: '一屏下单',
    close: '打开应用',
    type: '字号',
    numbers: '金额和数量',
    rows: '列表行',
    stepper: '数量步进器',
    flags: '例外标记',
    unsynced: '未同步提示',
    states: '四种状态',
    buttons: '按钮',
    loading: '加载',
    empty: '空',
    offline: '离线',
    failed: '出错',
  },
  scale: {
    hero: '大数字 22：合计、应交现金',
    head: '页头 20：门店和日期',
    num: '数字 18：行里的数量和金额',
    title: '小标题 17：分组和卡片的标题',
    body: '正文 16：商品名、按钮上的字',
    sub: '次要 14：单位、上次的量、时间',
    min: '最小 13：角标、脚注',
    bar: '底栏 12：只用在底栏的标签上',
  },
  store: 'Seoul',
  currency: 'UZS',
  lastLabel: (qty, unit) => `上次 ${qty} ${unit}`,
  more: (qty, unit) => `多 ${qty} ${unit}`,
  short: (qty, unit) => `少 ${qty} ${unit}`,
  priceChanged: '价格变了',
  notBought: '没买到',
  total: '合计',
  submit: (n) => `提交 ${n} 项`,
  saveDraft: '存为草稿',
  cannot: '确认收货',
  cannotWhy: '还有 2 行没有核对',
  emptyTitle: '今晚的货还没到',
  emptyBody: '到了会在这里列出要核对的几行。',
  emptyAction: '看昨天的',
  products: [
    p('番茄', 'Pomidor', 'kg', 0.5, 5, '5', '12000'),
    p('黄瓜', 'Bodring', 'kg', 0.5, 3.5, '4', '9500'),
    p('洋葱', 'Piyoz', 'kg', 0.5, 10, '10', '4200'),
    p('土豆', 'Kartoshka', 'kg', 0.5, 12, '15', '5800'),
    p('鸡蛋（30 个一板）', 'Tuxum (30 talik)', '板', 1, 2, '2', '48000'),
    p('牛肉，后腿', 'Mol goʻshti, son', 'kg', 0.5, 7.5, '8', '96000'),
    p('大米，长粒', 'Guruch, uzun donli', 'kg', 0.5, 0, '25', '18500'),
    p('葵花籽油 5 升', 'Kungaboqar yogʻi 5 l', '桶', 1, 1, '1', '132000'),
    p('小米辣', 'Achchiq qalampir', 'kg', 0.5, 0.5, '0.5', '35000'),
    p('一次性手套（100 只）', 'Bir martalik qoʻlqop (100)', '盒', 1, 0, '3', '27000'),
  ],
};

const uz: Samples = {
  chrome: {
    title: 'Komponentlar koʻrinishi',
    intro:
      'Yangi koʻrinishning shrift oʻlchamlari, tugmalari va toʻrt holati. Maʼlumotlar oʻylab topilgan.',
    language: 'Til',
    theme: 'Koʻrinish',
    light: 'Yorugʻ',
    dark: 'Qorongʻi',
    sizes: 'Shrift',
    sizesA: 'Taklif (matn 16)',
    sizesB: 'Bir pogʻona kichik (15)',
    view: 'Nima koʻrsatilsin',
    parts: 'Komponentlar',
    screen: 'Buyurtma ekrani',
    close: 'Ilovani ochish',
    type: 'Shrift oʻlchamlari',
    numbers: 'Summa va miqdor',
    rows: 'Roʻyxat qatori',
    stepper: 'Miqdorni oʻzgartirish',
    flags: 'Istisno belgilari',
    unsynced: 'Yuborilmagan oʻzgarishlar',
    states: 'Toʻrt holat',
    buttons: 'Tugmalar',
    loading: 'Yuklanmoqda',
    empty: 'Boʻsh',
    offline: 'Aloqa yoʻq',
    failed: 'Xato',
  },
  scale: {
    hero: 'Katta raqam 22: jami, topshiriladigan naqd pul',
    head: 'Sarlavha 20: doʻkon va sana',
    num: 'Raqam 18: qatordagi miqdor va summa',
    title: 'Kichik sarlavha 17: guruh va kartochka nomi',
    body: 'Matn 16: mahsulot nomi, tugmadagi yozuv',
    sub: 'Ikkinchi darajali 14: birlik, oldingi miqdor, vaqt',
    min: 'Eng kichik 13: belgilar, izohlar',
    bar: 'Pastki panel 12: faqat panel yozuvlari',
  },
  store: 'Seoul',
  currency: 'UZS',
  lastLabel: (qty, unit) => `oldin ${qty} ${unit}`,
  more: (qty, unit) => `${qty} ${unit} ortiq`,
  short: (qty, unit) => `${qty} ${unit} kam`,
  priceChanged: 'Narx oʻzgardi',
  notBought: 'Olinmadi',
  total: 'Jami',
  submit: (n) => `${n} ta mahsulotni yuborish`,
  saveDraft: 'Qoralama',
  cannot: 'Qabulni tasdiqlash',
  cannotWhy: 'Yana 2 qator tekshirilmagan',
  emptyTitle: 'Bugungi mahsulot hali kelmadi',
  emptyBody: 'Kelganda tekshiriladigan qatorlar shu yerda chiqadi.',
  emptyAction: 'Kechagini koʻrish',
  products: [
    p('Pomidor', 'Помидоры', 'kg', 0.5, 5, '5', '12000'),
    p('Bodring', 'Огурцы', 'kg', 0.5, 3.5, '4', '9500'),
    p('Piyoz', 'Лук', 'kg', 0.5, 10, '10', '4200'),
    p('Kartoshka', 'Картофель', 'kg', 0.5, 12, '15', '5800'),
    p('Tuxum (30 talik)', 'Яйца (30 шт.)', 'quti', 1, 2, '2', '48000'),
    p('Mol goʻshti, son qismi', 'Говядина, задняя часть', 'kg', 0.5, 7.5, '8', '96000'),
    p('Guruch, uzun donli', 'Рис длиннозёрный', 'kg', 0.5, 0, '25', '18500'),
    p('Kungaboqar yogʻi 5 l', 'Подсолнечное масло 5 л', 'dona', 1, 1, '1', '132000'),
    p('Achchiq qalampir', 'Острый перец', 'kg', 0.5, 0.5, '0,5', '35000'),
    p('Bir martalik qoʻlqop (100 dona)', 'Перчатки одноразовые (100)', 'quti', 1, 0, '3', '27000'),
  ],
};

const ru: Samples = {
  chrome: {
    title: 'Просмотр компонентов',
    intro: 'Размеры шрифта, элементы и четыре состояния нового вида. Данные выдуманы.',
    language: 'Язык',
    theme: 'Оформление',
    light: 'Светлое',
    dark: 'Тёмное',
    sizes: 'Шрифт',
    sizesA: 'Предложено (текст 16)',
    sizesB: 'На шаг меньше (15)',
    view: 'Что показать',
    parts: 'Компоненты',
    screen: 'Экран заказа',
    close: 'Открыть приложение',
    type: 'Размеры шрифта',
    numbers: 'Суммы и количества',
    rows: 'Строка списка',
    stepper: 'Изменение количества',
    flags: 'Отметки отклонений',
    unsynced: 'Неотправленные изменения',
    states: 'Четыре состояния',
    buttons: 'Кнопки',
    loading: 'Загрузка',
    empty: 'Пусто',
    offline: 'Нет связи',
    failed: 'Ошибка',
  },
  scale: {
    hero: 'Крупная цифра 22: итог, наличные к сдаче',
    head: 'Шапка 20: магазин и дата',
    num: 'Цифры 18: количество и сумма в строке',
    title: 'Подзаголовок 17: название группы и карточки',
    body: 'Текст 16: название товара, надпись на кнопке',
    sub: 'Второстепенный 14: единица, прошлое количество, время',
    min: 'Наименьший 13: значки, сноски',
    bar: 'Нижняя панель 12: только её подписи',
  },
  store: 'Seoul',
  currency: 'UZS',
  lastLabel: (qty, unit) => `в прошлый раз ${qty} ${unit}`,
  more: (qty, unit) => `больше на ${qty} ${unit}`,
  short: (qty, unit) => `меньше на ${qty} ${unit}`,
  priceChanged: 'Цена изменилась',
  notBought: 'Не куплено',
  total: 'Итого',
  submit: (n) => `Отправить: ${n}`,
  saveDraft: 'В черновик',
  cannot: 'Подтвердить приёмку',
  cannotWhy: 'Ещё 2 строки не проверены',
  emptyTitle: 'Сегодняшний товар ещё не привезли',
  emptyBody: 'Когда привезут, здесь появятся строки для проверки.',
  emptyAction: 'Посмотреть вчерашний',
  products: [
    p('Помидоры', 'Pomidor', 'кг', 0.5, 5, '5', '12000'),
    p('Огурцы', 'Bodring', 'кг', 0.5, 3.5, '4', '9500'),
    p('Лук репчатый', 'Piyoz', 'кг', 0.5, 10, '10', '4200'),
    p('Картофель', 'Kartoshka', 'кг', 0.5, 12, '15', '5800'),
    p('Яйца (30 шт.)', 'Tuxum (30 talik)', 'уп.', 1, 2, '2', '48000'),
    p('Говядина, задняя часть', 'Mol goʻshti, son qismi', 'кг', 0.5, 7.5, '8', '96000'),
    p('Рис длиннозёрный', 'Guruch, uzun donli', 'кг', 0.5, 0, '25', '18500'),
    p('Подсолнечное масло 5 л', 'Kungaboqar yogʻi 5 l', 'шт.', 1, 1, '1', '132000'),
    p('Острый перец', 'Achchiq qalampir', 'кг', 0.5, 0.5, '0,5', '35000'),
    p('Перчатки одноразовые (100 шт.)', 'Bir martalik qoʻlqop (100)', 'уп.', 1, 0, '3', '27000'),
  ],
};

const en: Samples = {
  chrome: {
    title: 'Component preview',
    intro: 'The sizes, controls and four states of the new look. All data is made up.',
    language: 'Language',
    theme: 'Look',
    light: 'Light',
    dark: 'Dark',
    sizes: 'Text size',
    sizesA: 'Proposed (text 16)',
    sizesB: 'One step smaller (15)',
    view: 'Show',
    parts: 'Components',
    screen: 'An order screen',
    close: 'Open the app',
    type: 'Text sizes',
    numbers: 'Amounts and quantities',
    rows: 'List row',
    stepper: 'Quantity stepper',
    flags: 'Exception flags',
    unsynced: 'Changes not sent yet',
    states: 'Four states',
    buttons: 'Buttons',
    loading: 'Loading',
    empty: 'Empty',
    offline: 'No connection',
    failed: 'Failed',
  },
  scale: {
    hero: 'Figure 22: a total, cash to hand in',
    head: 'First line 20: store and day',
    num: 'Numbers 18: quantity and amount in a row',
    title: 'Title 17: a group or a card',
    body: 'Text 16: product names, words on buttons',
    sub: 'Secondary 14: unit, last quantity, time',
    min: 'Smallest 13: badges, footnotes',
    bar: 'Bottom bar 12: its labels only',
  },
  store: 'Seoul',
  currency: 'UZS',
  lastLabel: (qty, unit) => `last ${qty} ${unit}`,
  more: (qty, unit) => `${qty} ${unit} more`,
  short: (qty, unit) => `${qty} ${unit} short`,
  priceChanged: 'Price changed',
  notBought: 'Not bought',
  total: 'Total',
  submit: (n) => `Submit ${n} items`,
  saveDraft: 'Save draft',
  cannot: 'Confirm receipt',
  cannotWhy: '2 rows are not checked yet',
  emptyTitle: 'Tonight’s goods have not arrived',
  emptyBody: 'When they do, the rows to check are listed here.',
  emptyAction: 'See yesterday’s',
  products: [
    p('Tomatoes', 'Pomidor', 'kg', 0.5, 5, '5', '12000'),
    p('Cucumbers', 'Bodring', 'kg', 0.5, 3.5, '4', '9500'),
    p('Onions', 'Piyoz', 'kg', 0.5, 10, '10', '4200'),
    p('Potatoes', 'Kartoshka', 'kg', 0.5, 12, '15', '5800'),
    p('Eggs (tray of 30)', 'Tuxum (30 talik)', 'tray', 1, 2, '2', '48000'),
    p('Beef, hind leg', 'Mol goʻshti, son qismi', 'kg', 0.5, 7.5, '8', '96000'),
    p('Rice, long grain', 'Guruch, uzun donli', 'kg', 0.5, 0, '25', '18500'),
    p('Sunflower oil 5 l', 'Kungaboqar yogʻi 5 l', 'pc', 1, 1, '1', '132000'),
    p('Hot peppers', 'Achchiq qalampir', 'kg', 0.5, 0.5, '0.5', '35000'),
    p('Disposable gloves (100)', 'Bir martalik qoʻlqop (100)', 'box', 1, 0, '3', '27000'),
  ],
};

export const SAMPLES: Record<Locale, Samples> = { zh, uz, ru, en };
