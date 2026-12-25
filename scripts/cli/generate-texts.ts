import { LANGUAGES, type Language } from "../../src/lib/i18n/languages";
import { UNTRANSLATED_FILE, flatten, parseMarks } from "../lib/messages";
import { readConfig } from "./config";
import type { CliIo } from "./io";

/** The sentences every generated screen has (buttons, empty list, errors). `{name}` and `{feature}` are replaced. */
const en = {
  description: "The {name} of the platform.",
  descriptionOrg: "The {name} of your company.",
  descriptionApp: "Your {name}.",
  screen: "The {name} of {feature}.",
  search: "Search",
  yes: "Yes",
  no: "No",
  emptyTitle: "Nothing here yet",
  emptyBody: "Nothing matches these filters.",
  helpMore: "More about {field}",
  exampleWord: "Example",
  new: "New record",
  newDescription: "Fill in the fields and save.",
  requiredNote: "Fields marked with * are required.",
  editTitle: "Edit record",
  detailTitle: "Record",
  emptyValue: "Empty",
  protected: "System",
  detailDescription: "Everything saved about this record.",
  open: "Open",
  edit: "Edit",
  create: "Create",
  save: "Save changes",
  cancel: "Cancel",
  delete: "Delete",
  deleteTitle: "Delete this record?",
  deleteBody: "It will be removed from the list. This cannot be undone from here.",
  forbidden: "You do not have permission to do this.",
  invalid: "It was not saved: fill in or fix the highlighted fields.",
  unavailable: "The service did not answer. Try again in a moment.",
  backend: "It was not saved. Check the data and try again.",
  notFound: "This record no longer exists.",
  created: "Created",
  updated: "Last change",
};
type Phrases = typeof en;

/**
 * A language without its phrases here starts with the English ones, marked as untranslated: adding a language never
 * breaks the generator.
 */
const PHRASES: Partial<Record<Language, Phrases>> = {
  en,
  es: {
    description: "Lo de {name} en la plataforma.",
    descriptionOrg: "Lo de {name} en tu empresa.",
    descriptionApp: "Lo de {name} en tu cuenta.",
    screen: "Lo de {name} en {feature}.",
    search: "Buscar",
    yes: "Sí",
    no: "No",
    emptyTitle: "Aún no hay nada",
    emptyBody: "Nada coincide con estos filtros.",
    helpMore: "Más sobre {field}",
    exampleWord: "Ejemplo",
    new: "Nuevo registro",
    newDescription: "Completa los campos y guarda.",
    requiredNote: "Los campos con * son obligatorios.",
    editTitle: "Editar registro",
    detailTitle: "Registro",
    emptyValue: "Vacío",
    protected: "Sistema",
    detailDescription: "Todo lo guardado de este registro.",
    open: "Abrir",
    edit: "Editar",
    create: "Crear",
    save: "Guardar cambios",
    cancel: "Cancelar",
    delete: "Eliminar",
    deleteTitle: "¿Eliminar este registro?",
    deleteBody: "Saldrá de la lista. Desde aquí no se puede deshacer.",
    forbidden: "No tienes permiso para hacer esto.",
    invalid: "No se guardó: completa o corrige los campos marcados.",
    unavailable: "El servicio no respondió. Inténtalo de nuevo en un momento.",
    backend: "No se guardó. Revisa los datos e inténtalo de nuevo.",
    notFound: "Este registro ya no existe.",
    created: "Creado",
    updated: "Último cambio",
  },
  "pt-BR": {
    description: "Tudo sobre {name} na plataforma.",
    descriptionOrg: "Tudo sobre {name} na sua empresa.",
    descriptionApp: "Tudo sobre {name} na sua conta.",
    screen: "Tudo sobre {name} em {feature}.",
    search: "Buscar",
    yes: "Sim",
    no: "Não",
    emptyTitle: "Ainda não há nada aqui",
    emptyBody: "Nada corresponde a estes filtros.",
    helpMore: "Mais sobre {field}",
    exampleWord: "Exemplo",
    new: "Novo registro",
    newDescription: "Preencha os campos e salve.",
    requiredNote: "Os campos com * são obrigatórios.",
    editTitle: "Editar registro",
    detailTitle: "Registro",
    emptyValue: "Vazio",
    protected: "Sistema",
    detailDescription: "Tudo o que está salvo neste registro.",
    open: "Abrir",
    edit: "Editar",
    create: "Criar",
    save: "Salvar alterações",
    cancel: "Cancelar",
    delete: "Excluir",
    deleteTitle: "Excluir este registro?",
    deleteBody: "Ele sairá da lista. Por aqui não é possível desfazer.",
    forbidden: "Você não tem permissão para fazer isto.",
    invalid: "Não foi salvo: preencha ou corrija os campos destacados.",
    unavailable: "O serviço não respondeu. Tente de novo em instantes.",
    backend: "Não foi salvo. Confira os dados e tente de novo.",
    notFound: "Este registro não existe mais.",
    created: "Criado em",
    updated: "Última alteração",
  },
  "zh-CN": {
    description: "平台的 {name}。",
    descriptionOrg: "你公司的 {name}。",
    descriptionApp: "你的 {name}。",
    screen: "{feature} 的 {name}。",
    search: "搜索",
    yes: "是",
    no: "否",
    emptyTitle: "这里还没有内容",
    emptyBody: "没有符合这些筛选条件的内容。",
    helpMore: "关于“{field}”的更多信息",
    exampleWord: "示例",
    new: "新建记录",
    newDescription: "填写各项并保存。",
    requiredNote: "带 * 的为必填项。",
    editTitle: "编辑记录",
    detailTitle: "记录",
    emptyValue: "空",
    protected: "系统",
    detailDescription: "此记录保存的全部内容。",
    open: "打开",
    edit: "编辑",
    create: "创建",
    save: "保存更改",
    cancel: "取消",
    delete: "删除",
    deleteTitle: "要删除此记录吗？",
    deleteBody: "它将从列表中移除。在此处无法撤销。",
    forbidden: "你没有执行此操作的权限。",
    invalid: "未保存：请填写或修正标出的项。",
    unavailable: "服务没有响应，请稍后重试。",
    backend: "未能保存。请检查数据后重试。",
    notFound: "此记录已不存在。",
    created: "创建时间",
    updated: "最近更改",
  },
  ja: {
    description: "プラットフォームの{name}です。",
    descriptionOrg: "あなたの会社の{name}です。",
    descriptionApp: "あなたの{name}です。",
    screen: "{feature}の{name}です。",
    search: "検索",
    yes: "はい",
    no: "いいえ",
    emptyTitle: "まだ何もありません",
    emptyBody: "このフィルターに一致するものはありません。",
    helpMore: "{field}の詳細",
    exampleWord: "例",
    new: "新しいレコード",
    newDescription: "項目を入力して保存してください。",
    requiredNote: "* の付いた項目は必須です。",
    editTitle: "レコードを編集",
    detailTitle: "レコード",
    emptyValue: "空",
    protected: "システム",
    detailDescription: "このレコードに保存されているすべての内容です。",
    open: "開く",
    edit: "編集",
    create: "作成",
    save: "変更を保存",
    cancel: "キャンセル",
    delete: "削除",
    deleteTitle: "このレコードを削除しますか？",
    deleteBody: "一覧から削除されます。この画面からは元に戻せません。",
    forbidden: "この操作を行う権限がありません。",
    invalid: "保存されませんでした。強調表示された項目を入力または修正してください。",
    unavailable: "サービスから応答がありません。しばらくしてからもう一度お試しください。",
    backend: "保存できませんでした。内容を確認して、もう一度お試しください。",
    notFound: "このレコードはもう存在しません。",
    created: "作成日時",
    updated: "最終更新",
  },
};

const fill = (text: string, values: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);

/** Text of a reason of the backend: English always; the other languages when the spec has them. */
export type ReasonText = { en: string } & Partial<Record<Language, string>>;

/** A title inside a sentence: "Credit packs" is "credit packs", and "AI credit rates" stays as it is. */
const inSentence = (title: string): string =>
  /^\p{Lu}\p{Lu}/u.test(title) ? title : title.charAt(0).toLowerCase() + title.slice(1);

/** The texts of a feature that come from its contract: they are in English, whatever the language of the file. */
export interface ContractTexts {
  module: string;
  /** Who the screen is for: the platform (when it is missing), a company or one person. */
  area?: "app" | "org" | "platform";
  /** The values of each `enum` in words, by field. */
  values?: Record<string, Record<string, string>>;
  /** What the rows are called ("Credit packs"). */
  title: string;
  columns: Record<string, string>;
  /** Only for a feature with a detail page or a form. */
  pages?: {
    fields: Record<string, string>;
    help: Record<string, string>;
    examples: Record<string, string>;
    reasons: Record<string, ReasonText>;
    protectedBadge: boolean;
  };
}

export interface GeneratedMessages {
  json: string;
  /** Keys (without the module) whose text is still the English one; empty for English. */
  untranslated: string[];
}

/** The dates every table of the backend has: they are not words of the module, so they come translated. */
const DATES_OF_EVERY_TABLE: Record<string, "created" | "updated"> = {
  created_date: "created",
  updated_date: "updated",
};

const labelsIn = (block: Record<string, string>, phrases: Phrases): Record<string, string> =>
  Object.fromEntries(
    Object.entries(block).map(([key, label]) => {
      const phrase = DATES_OF_EVERY_TABLE[key];
      return [key, phrase === undefined ? label : phrases[phrase]];
    }),
  );

const keysOf = (path: string, block: Record<string, string>): string[] =>
  Object.keys(block)
    .filter((key) => DATES_OF_EVERY_TABLE[key] === undefined || !/^(columns|fields)$/.test(path))
    .map((key) => `${path}.${key}`);

/** The message file of a feature in one language: our sentences translated, the words of the contract in English. */
export function featureMessages(texts: ContractTexts, language: Language): GeneratedMessages {
  const phrases = PHRASES[language] ?? en;
  const { module, title, columns, pages, values = {} } = texts;
  const about = {
    platform: phrases.description,
    org: phrases.descriptionOrg,
    app: phrases.descriptionApp,
  }[texts.area ?? "platform"];
  const reasons = Object.entries(pages?.reasons ?? {});
  const tree = {
    nav: { title },
    title,
    description: fill(about, { name: inSentence(title) }),
    search: phrases.search,
    yes: phrases.yes,
    no: phrases.no,
    empty: { title: phrases.emptyTitle, body: phrases.emptyBody },
    columns: labelsIn(columns, phrases),
    ...(Object.keys(values).length === 0 ? {} : { values }),
    ...(pages === undefined
      ? {}
      : {
          fields: labelsIn(pages.fields, phrases),
          helpMore: phrases.helpMore,
          exampleWord: phrases.exampleWord,
          help: pages.help,
          examples: pages.examples,
          new: phrases.new,
          newDescription: phrases.newDescription,
          requiredNote: phrases.requiredNote,
          editTitle: phrases.editTitle,
          detailTitle: phrases.detailTitle,
          emptyValue: phrases.emptyValue,
          ...(pages.protectedBadge ? { protected: phrases.protected } : {}),
          detailDescription: phrases.detailDescription,
          actions: { open: phrases.open, edit: phrases.edit },
          form: { create: phrases.create, save: phrases.save, cancel: phrases.cancel },
          delete: {
            action: phrases.delete,
            title: phrases.deleteTitle,
            body: phrases.deleteBody,
            cancel: phrases.cancel,
          },
          errors: {
            forbidden: phrases.forbidden,
            invalid: phrases.invalid,
            unavailable: phrases.unavailable,
            backend: phrases.backend,
            notFound: phrases.notFound,
            reasons: Object.fromEntries(
              reasons.map(([reason, text]) => [reason, text[language] ?? text.en]),
            ),
          },
        }),
  };
  const fromContract = [
    "nav.title",
    "title",
    ...keysOf("columns", columns),
    ...Object.entries(values).flatMap(([field, block]) => keysOf(`values.${field}`, block)),
    ...(pages === undefined
      ? []
      : [
          ...keysOf("fields", pages.fields),
          ...keysOf("help", pages.help),
          ...keysOf("examples", pages.examples),
          ...reasons
            .filter(([, text]) => text[language] === undefined)
            .map(([reason]) => `errors.reasons.${reason}`),
        ]),
  ];
  return {
    json: `${JSON.stringify({ [module]: tree }, null, 2)}\n`,
    untranslated:
      language === "en"
        ? []
        : PHRASES[language] === undefined
          ? [...flatten(tree).keys()]
          : fromContract,
  };
}

/** The texts of one more screen: its title is the name of the screen, in English. */
export function screenMessages(
  feature: string,
  name: string,
  title: string,
  language: Language,
): { title: string; description: string } {
  return { title, description: fill((PHRASES[language] ?? en).screen, { name, feature }) };
}

/** The languages the generator writes: the active ones of the project, and English, which is what the rest start from. */
export function languagesToWrite(io: CliIo): Language[] {
  const config = readConfig(io);
  const active = config.ok ? config.config.I18N.LOCALES : LANGUAGES;
  return LANGUAGES.filter((language) => language === "en" || active.includes(language));
}

/** Adds the keys to the list that `npm run messages` reads (`.tenshi-frontend/untranslated.json`). */
export function markUntranslated(
  io: CliIo,
  module: string,
  marks: readonly { language: Language; keys: readonly string[] }[],
): void {
  const added = marks.filter((mark) => mark.keys.length > 0);
  if (added.length === 0) return;
  const path = io.files.join(io.cwd, ...UNTRANSLATED_FILE.split("/"));
  const all = parseMarks(io.files.read(path));
  const own = { ...all[module] };
  for (const { language, keys } of added)
    own[language] = [...new Set([...(own[language] ?? []), ...keys])].sort();
  const sorted = Object.entries({ ...all, [module]: own }).sort(([a], [b]) => a.localeCompare(b));
  io.files.write(path, `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`);
}
