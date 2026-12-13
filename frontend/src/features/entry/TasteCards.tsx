import { Check } from "lucide-react";
import { useLanguage } from "../../i18n/context";
import { catalog } from "../purchases/catalog";
import { photos } from "../landing/menuCopy";
import { useLaptop } from "../landing/useLaptopHome";

export function TasteCards<T extends string>({
  rows,
  selected,
  onSelect,
}: {
  rows: { id: T; name: string }[];
  selected: string | null;
  onSelect: (id: T) => void;
}) {
  const wide = useLaptop();
  const { language } = useLanguage();
  if (!wide || !rows.length) return null;
  return (
    <div
      className="taste-cards"
      role="group"
      aria-label={language === "ar" ? "اختيار بالصور" : "Choose by photo"}
    >
      {rows.map(({ id, name }) => (
        <button
          type="button"
          key={id}
          onClick={() => onSelect(id)}
          aria-pressed={id === selected}
        >
          {catalog.some((row) => row.id === id && row.image) && (
            <img src={photos + id + ".webp"} alt="" />
          )}
          <span>
            {name}
            {id === selected && <Check aria-hidden="true" size={16} />}
          </span>
        </button>
      ))}
    </div>
  );
}
