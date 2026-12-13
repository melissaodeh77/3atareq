import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { demoImages } from "../demo/catalogRepository";
import type { DemoBranch, Marketing } from "../demo/catalogRepository";
import { useCatalog } from "../demo/context";
import { categories } from "../purchases/catalog";
import type { Category, LocalName, Product } from "../purchases/catalog";
import { oneOf } from "../purchases/purchase";
import { DataTable, useAdminLocale } from "./AdminData";

type ManageKind = "products" | "branches";
type Entry = Product | DemoBranch;
type Draft = {
  id: string;
  name: LocalName;
  active: boolean;
  category: Category;
  price: string;
  image: string;
};
const blank: Draft = {
  id: "",
  name: { ar: "", en: "" },
  active: true,
  category: "cookie",
  price: "",
  image: "",
};

export function AdminCatalog({ kind }: { kind: ManageKind }) {
  const { tr, language, amount } = useAdminLocale();
  const { repository, snapshot } = useCatalog();
  const products = kind === "products";
  const rows = snapshot.value[kind];
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [draft, setDraft] = useState<Draft>(blank);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [staging, setStaging] = useState<Entry | null>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);

  function openEditor(entry?: Entry) {
    setEditingId(entry?.id);
    setDraft(
      entry
        ? {
            ...blank,
            ...entry,
            price: "price" in entry ? String(entry.price) : "",
            image: "image" in entry ? (entry.image ?? "") : "",
          }
        : blank,
    );
    setMessage("");
    setError(false);
    editor.current?.showModal();
  }

  function notice(status: string) {
    setError(status === "invalid");
    setMessage(
      status === "invalid"
        ? tr(
            "راجع المرجع والأسماء والسعر. المرجع لازم يكون فريد.",
            "Check the identifier, names and price. Identifiers must be unique.",
          )
        : status === "session"
          ? tr(
              "التغيير متاح في الجلسة الحالية.",
              "The change is available in this session.",
            )
          : tr("تم حفظ التغيير.", "Change saved."),
    );
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const base = {
      id: draft.id.trim().toLowerCase(),
      name: { ar: draft.name.ar.trim(), en: draft.name.en.trim() },
      active: draft.active,
    };
    const result = products
      ? repository.saveProduct(
          {
            ...base,
            category: draft.category,
            price: Number(draft.price),
            image: draft.image || undefined,
          },
          editingId,
        )
      : repository.saveBranch(
          { ...base, coordinates: "unverified" },
          editingId,
        );
    notice(result);
    if (result !== "invalid") editor.current?.close();
  }

  function setActive(row: Entry) {
    const update = { ...row, active: !row.active };
    notice(
      "category" in row
        ? repository.saveProduct(update, row.id)
        : repository.saveBranch(update, row.id),
    );
    confirmation.current?.close();
  }

  const status = (row: Entry) =>
    row.active ? tr("نشط", "Active") : tr("موقوف", "Inactive");
  const categoryName = (value: Category) =>
    ({
      cookie: tr("كوكيز", "Cookie"),
      drink: tr("مشروب", "Drink"),
      other: tr("أخرى", "Other"),
    })[value];
  return (
    <>
      <section className="demo-surface">
        <h2>
          {products
            ? tr("إدارة كتالوج المنتجات", "Product catalog management")
            : tr("إدارة دليل الفروع", "Branch directory management")}
        </h2>
        <p className="demo-help">
          {products
            ? tr(
                "الأسعار المعروضة توضيحية. الإيقاف يحافظ على الطلبات التاريخية.",
                "Illustrative prices. Deactivation preserves historical receipts.",
              )
            : tr(
                "مواقع الفروع تحتاج إحداثيات معتمدة قبل استخدامها في التذكير.",
                "Branch locations require verified coordinates before use in proximity reminders.",
              )}
        </p>
        <div className="work-filters">
          <label className="demo-field">
            {tr("ابحث في الدليل", "Search directory")}
            <input
              type="search"
              className="demo-input"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          {products && (
            <label className="demo-field">
              {tr("الفئة", "Category")}
              <select
                className="demo-input"
                value={category}
                onChange={(event) => setCategory(event.currentTarget.value)}
              >
                <option value="">{tr("كل الفئات", "All categories")}</option>
                {categories.map((key) => (
                  <option key={key} value={key}>
                    {categoryName(key)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button
          className="button button--primary"
          type="button"
          onClick={() => openEditor()}
        >
          {products
            ? tr("أضف منتج تجريبي", "Add demo product")
            : tr("أضف فرع تجريبي", "Add demo branch")}
        </button>
        {message && !error && <p role="status">{message}</p>}
      </section>
      <DataTable
        key={query + category}
        title={
          products
            ? tr("دليل المنتجات", "Product directory")
            : tr("دليل الفروع", "Branch directory")
        }
        columns={
          products
            ? [
                tr("المنتج", "Product"),
                tr("الفئة", "Category"),
                tr("السعر", "Price"),
                tr("الحالة", "Status"),
                tr("الخيارات", "Actions"),
              ]
            : [
                tr("الفرع", "Branch"),
                tr("الإحداثيات", "Coordinates"),
                tr("الحالة", "Status"),
                tr("الخيارات", "Actions"),
              ]
        }
        rows={rows
          .filter(
            (row) =>
              (row.name[language] + " " + row.id)
                .toLowerCase()
                .includes(query.trim().toLowerCase()) &&
              (!category || ("category" in row && row.category === category)),
          )
          .map((row) => ({
            key: row.id,
            cells: [
              <span>
                <strong>{row.name[language]}</strong>
                <br />
                <bdi className="demo-help">{row.id}</bdi>
              </span>,
              ...("category" in row
                ? [categoryName(row.category), amount(row.price)]
                : [tr("غير معتمدة", "Unverified")]),
              status(row),
              <div className="admin-cell-actions">
                <button
                  className="button button--outline"
                  type="button"
                  onClick={() => openEditor(row)}
                >
                  {tr("عدّل", "Edit")}{" "}
                  <span className="sr-only">{row.name[language]}</span>
                </button>
                <button
                  className="button button--outline"
                  type="button"
                  onClick={() => {
                    if (!row.active) setActive(row);
                    else {
                      setStaging(row);
                      confirmation.current?.showModal();
                    }
                  }}
                >
                  {row.active
                    ? tr("أوقف", "Deactivate")
                    : tr("فعّل", "Activate")}{" "}
                  <span className="sr-only">{row.name[language]}</span>
                </button>
              </div>,
            ],
          }))}
      />
      <dialog
        className="reset-dialog admin-editor"
        ref={editor}
        aria-labelledby="catalog-editor-title"
      >
        <h2 id="catalog-editor-title">
          {editingId
            ? tr("عدّل السجل", "Edit directory record")
            : tr("أضف سجل تجريبي", "Add demonstration record")}
        </h2>
        <form className="work-form" onSubmit={save}>
          <label className="demo-field">
            {tr("مرجع ثابت", "Stable identifier")}
            <input
              className="demo-input"
              dir="ltr"
              value={draft.id}
              maxLength={96}
              required
              readOnly={Boolean(editingId)}
              onChange={(event) =>
                setDraft({ ...draft, id: event.currentTarget.value })
              }
            />
          </label>
          <div className="work-filters">
            <label className="demo-field">
              {tr("الاسم بالعربي", "Arabic name")}
              <input
                className="demo-input"
                dir="rtl"
                value={draft.name.ar}
                maxLength={90}
                required
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    name: { ...draft.name, ar: event.currentTarget.value },
                  })
                }
              />
            </label>
            <label className="demo-field">
              {tr("الاسم بالإنجليزي", "English name")}
              <input
                className="demo-input"
                dir="ltr"
                value={draft.name.en}
                maxLength={90}
                required
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    name: { ...draft.name, en: event.currentTarget.value },
                  })
                }
              />
            </label>
          </div>
          {products && (
            <>
              <div className="work-filters">
                <label className="demo-field">
                  {tr("الفئة", "Category")}
                  <select
                    className="demo-input"
                    disabled={Boolean(editingId)}
                    value={draft.category}
                    onChange={(event) => {
                      if (oneOf(categories, event.currentTarget.value))
                        setDraft({
                          ...draft,
                          category: event.currentTarget.value,
                        });
                    }}
                  >
                    {categories.map((code) => (
                      <option key={code} value={code}>
                        {categoryName(code)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="demo-field">
                  {tr("السعر بالأغورات", "Price in minor units")}
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    step={1}
                    className="demo-input"
                    value={draft.price}
                    required
                    onChange={(event) =>
                      setDraft({ ...draft, price: event.currentTarget.value })
                    }
                  />
                </label>
              </div>
              <label className="demo-field">
                {tr("صورة من الأصول الموجودة", "Existing illustrative asset")}
                <select
                  className="demo-input"
                  value={draft.image}
                  onChange={(event) =>
                    setDraft({ ...draft, image: event.currentTarget.value })
                  }
                >
                  <option value="">{tr("بدون صورة", "No image")}</option>
                  {demoImages.map((url) => (
                    <option key={url} value={url}>
                      {url.split("/").at(-1)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="demo-error">
              {message}
            </p>
          )}
          <div className="demo-actions">
            <button type="submit" className="button button--primary">
              {tr("احفظ", "Save record")}
            </button>
            <button
              type="button"
              className="button button--outline"
              onClick={() => editor.current?.close()}
            >
              {tr("إلغاء", "Cancel")}
            </button>
          </div>
        </form>
      </dialog>
      <dialog
        className="reset-dialog"
        ref={confirmation}
        aria-labelledby="catalog-confirm-title"
      >
        <h2 id="catalog-confirm-title">
          {tr("تأكيد الإيقاف", "Confirm deactivation")}
        </h2>
        {staging && (
          <p>
            {staging.name[language]} ·{" "}
            {tr(
              "السجلات السابقة بتضل محفوظة.",
              "Historical records remain available.",
            )}
          </p>
        )}
        <div className="demo-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              if (staging) setActive(staging);
            }}
          >
            {tr("أكّد الإيقاف", "Confirm deactivation")}
          </button>
          <form method="dialog">
            <button type="submit" className="button button--outline">
              {tr("إلغاء", "Cancel")}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}

const countSettings = [
  "confidentDrinks",
  "reactivationDays",
  "validityDays",
  "dismissalDays",
  "avoidanceDays",
  "offerPercent",
  "offerDays",
] as const;

export function MarketingSettings() {
  const { tr, language } = useAdminLocale();
  const { repository, snapshot } = useCatalog();
  const { marketing, products } = snapshot.value;
  const [draft, setDraft] = useState<Marketing>(marketing);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState(false);
  const drinks = products.filter((row) => row.category === "drink");
  const cookies = products.filter((row) => row.category === "cookie");
  const [current, setCurrent] = useState(drinks[0]?.id ?? "");
  const [pairing, setPairing] = useState(
    (draft.pairings[current] ?? []).join(", "),
  );
  const labels = [
    tr("طلبات لاختيار مشروب مرصود", "Observed drink evidence minimum"),
    tr("أيام إعادة تنشيط اقتراح الكوكيز", "Cookie reactivation days"),
    tr("مدة صلاحية الاقتراح بالأيام", "Recommendation validity days"),
    tr("مدة تأجيل الاقتراح المستبعد", "Dismissal cooldown days"),
    tr("مدة الاستبعاد بعد تقييم سلبي", "Negative-feedback avoidance days"),
    tr("نسبة العرض التجريبي", "Demo offer percentage"),
    tr("صلاحية العروض الجديدة بالأيام", "New offer validity days"),
  ];
  function updateSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const order = pairing
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const result = repository.saveMarketing({
      ...draft,
      pairings: current
        ? { ...draft.pairings, [current]: order }
        : draft.pairings,
    });
    setInvalid(result === "invalid");
    if (result === "invalid")
      setMessage(
        tr(
          "راجع القيم وترتيب المنتجات. إذا تغيّرت الإعدادات بتبويب ثاني، حدّث الصفحة.",
          "Review the limits and product order. Reload if settings were edited in another tab.",
        ),
      );
    else {
      setDraft(repository.getSnapshot().value.marketing);
      setMessage(
        result === "session"
          ? tr("التغيير لهالجلسة.", "Settings changed for this session.")
          : tr("تم حفظ الإعدادات.", "Settings saved."),
      );
    }
  }
  return (
    <form className="demo-surface work-form" onSubmit={updateSettings}>
      <h2>{tr("قواعد الاقتراحات", "Recommendation policies")}</h2>
      <p>
        {tr("إصدار الإعدادات", "Settings revision")} ·{" "}
        <bdi>{marketing.revision}</bdi>
      </p>
      <div className="work-filters">
        {countSettings.map((key, index) => (
          <label className="demo-field" key={key}>
            {labels[index]}
            <input
              type="number"
              step={1}
              min={1}
              max={120}
              className="demo-input"
              value={draft[key]}
              onChange={(event) =>
                setDraft({ ...draft, [key]: Number(event.currentTarget.value) })
              }
            />
          </label>
        ))}
      </div>
      <label className="demo-choice">
        <input
          type="checkbox"
          checked={draft.offerEnabled}
          onChange={(event) =>
            setDraft({ ...draft, offerEnabled: event.currentTarget.checked })
          }
        />{" "}
        {tr(
          "فعّل إصدار عروض التجربة الأولى",
          "Enable new first-trial demo offers",
        )}
      </label>
      <div className="work-filters">
        <label className="demo-field">
          {tr("المشروب للتركيبة", "Drink for pairing")}
          <select
            className="demo-input"
            value={current}
            onChange={(event) => {
              const next = event.currentTarget.value;
              setDraft({
                ...draft,
                pairings: {
                  ...draft.pairings,
                  [current]: pairing
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean),
                },
              });
              setCurrent(next);
              setPairing((draft.pairings[next] ?? []).join(", "));
            }}
          >
            {drinks.map(({ id, name }) => (
              <option key={id} value={id}>
                {name[language]}
              </option>
            ))}
          </select>
        </label>
        <label className="demo-field">
          {tr(
            "ترتيب مراجع الكوكيز، مفصولة بفاصلة",
            "Cookie IDs in priority order, comma-separated",
          )}
          <input
            className="demo-input"
            dir="ltr"
            value={pairing}
            onChange={(event) => setPairing(event.currentTarget.value)}
          />
        </label>
      </div>
      <p className="demo-help">{cookies.map(({ id }) => id).join(" · ")}</p>
      <p className="demo-help">
        {tr(
          "الإعدادات الجديدة تُستخدم بالقرارات القادمة. الإشعارات بانتظار المرحلة ٦.",
          "New settings apply to future decisions. Notification controls await Phase 6.",
        )}
      </p>
      <button className="button button--primary" type="submit">
        {tr("احفظ الإعدادات", "Save marketing settings")}
      </button>
      {message && (
        <p
          className={invalid ? "demo-error" : undefined}
          role={invalid ? "alert" : "status"}
        >
          {message}
        </p>
      )}
    </form>
  );
}
