import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, NavLink } from "react-router";
import type { ApiPage } from "../services/backendApi";
import {
  useForegroundLocation,
  type LocationStatus,
} from "../features/location/useForegroundLocation";
import { useLanguage } from "../i18n/context";
import { useImpression } from "../features/recommendations/useImpression";
import {
  Failure,
  Panel,
  useRemote,
  useText,
  type Branch,
  type Preferences,
  type Profile,
} from "./common";
import { queryClient, request } from "./session";

type Notice = {
  id: string;
  branchId: string;
  recommendationId: string | null;
  template: "nearby-branch" | "nearby-first-cookie" | "nearby-repeat-cookie";
  createdAt: string;
  expiresAt: string;
  readAt: string | null;
};
const root = "/customers/me/notifications";
const refreshNotices = () =>
  queryClient.invalidateQueries({
    predicate: ({ queryKey }) => String(queryKey[1]).startsWith(root),
  });
function notificationAction(id: string, type: "presented" | "cta") {
  return request<void>(`${root}/${id}/events`, {
    method: "POST",
    body: { type },
  });
}

function NearbyBanner({
  row,
  onClose,
  onError,
}: {
  row: Notice;
  onClose: () => void;
  onError: (error: unknown) => void;
}) {
  const t = useText();
  const visible = useImpression(row.id, () => {
    void notificationAction(row.id, "presented").catch(onError);
  });
  return (
    <aside
      ref={visible}
      className="live-banner"
      aria-label={t("تذكير فرع قريب", "Nearby branch reminder")}
    >
      <p role="status">{noticeText(row, t)}</p>
      <div className="live-actions">
        <Link
          to="/app/notifications"
          onClick={() => {
            void notificationAction(row.id, "presented").catch(onError);
            onClose();
          }}
        >
          {t("عرض الإشعار", "View notification")}
        </Link>
        <button type="button" onClick={onClose}>
          {t("إغلاق", "Close")}
        </button>
      </div>
    </aside>
  );
}
const LocationContext = createContext<{
  branches: Branch[];
  monitor: ReturnType<typeof useForegroundLocation>;
  profile?: Profile;
  error: unknown;
  loading: boolean;
} | null>(null);

function useLocationData() {
  const context = useContext(LocationContext);
  if (!context) throw new Error("Location provider is required");
  return context;
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const branchQuery = useRemote<ApiPage<Branch>>("/branches?limit=100");
  const profile = useRemote<Profile>("/customers/me");
  const [banner, setBanner] = useState<Notice>();
  const [problem, setProblem] = useState<unknown>();
  const points = useMemo(
    () =>
      (branchQuery.data?.items ?? []).flatMap((row) =>
        row.active && row.coordinateStatus === "verified" && row.coordinates
          ? [{ id: row.id, ...row.coordinates }]
          : [],
      ),
    [branchQuery.data],
  );
  const monitor = useForegroundLocation({
    enabled: Boolean(
      profile.data?.preferences.locationEnabled && points.length,
    ),
    branches: points,
    onNearby(branchId, signal) {
      if (!profile.data?.preferences.locationReminders) return;
      setProblem(undefined);
      void request<{ notification: Notice | null }>(`${root}/nearby`, {
        method: "POST",
        body: { branchId },
        signal,
      })
        .then(({ notification }) => {
          if (!notification || signal.aborted) return;
          setBanner(notification);
          void refreshNotices();
        })
        .catch((error: unknown) => {
          if (!signal.aborted) setProblem(error);
        });
    },
  });
  const closeBanner = () => setBanner(undefined);
  return (
    <LocationContext.Provider
      value={{
        branches: branchQuery.data?.items ?? [],
        monitor,
        profile: profile.data,
        error: branchQuery.error ?? profile.error ?? problem,
        loading: branchQuery.isPending || profile.isPending,
      }}
    >
      {banner &&
        monitor.watching &&
        profile.data?.preferences.locationReminders && (
          <NearbyBanner
            row={
              profile.data.preferences.promotions &&
              profile.data.preferences.recommendations
                ? banner
                : { ...banner, template: "nearby-branch" }
            }
            onClose={closeBanner}
            onError={setProblem}
          />
        )}
      {children}
    </LocationContext.Provider>
  );
}

const statuses: Record<LocationStatus, [string, string]> = {
  idle: ["مراقبة الموقع متوقفة.", "Location monitoring is off."],
  locating: ["جاري التحقق من الموقع…", "Checking location…"],
  watching: [
    "المراقبة مفعّلة في هذه الصفحة.",
    "Foreground monitoring is active.",
  ],
  ready: ["تم حساب المسافة التقريبية.", "Approximate distance calculated."],
  unsupported: [
    "الموقع يحتاج متصفحاً يدعمه واتصالاً آمناً.",
    "Location requires a supported browser and a secure connection.",
  ],
  denied: [
    "إذن الموقع مرفوض في المتصفح.",
    "Location permission is blocked in your browser.",
  ],
  timeout: ["انتهت مهلة تحديد الموقع.", "The location request timed out."],
  unavailable: ["الموقع غير متاح حالياً.", "Location is currently unavailable."],
  imprecise: [
    "قراءة الموقع غير دقيقة أو قديمة.",
    "The location reading is imprecise or stale.",
  ],
  hidden: [
    "توقفت المراقبة عند مغادرة الصفحة.",
    "Monitoring stopped when the page became hidden.",
  ],
};

export function LocationSettings() {
  const t = useText();
  const { monitor, profile, branches, error, loading } = useLocationData();
  const save = useMutation({
    mutationFn: (body: Partial<Preferences>) =>
      request<Profile>("/customers/me/preferences", { method: "PATCH", body }),
    onSuccess: (row) => {
      queryClient.setQueriesData(
        { predicate: ({ queryKey }) => queryKey[1] === "/customers/me" },
        row,
      );
    },
  });
  const verified = branches.some(
    (row) =>
      row.active && row.coordinateStatus === "verified" && row.coordinates,
  );
  const controls = [
    [
      "locationEnabled",
      t("السماح بميزة الموقع", "Enable location"),
      t(
        "تحتاج إلى اختيار التحقق أو البدء كل مرة.",
        "Choose Check or Start each time you use location.",
      ),
    ],
    [
      "locationReminders",
      t("تذكيرات الفروع القريبة", "Nearby branch reminders"),
      t(
        "إشعار داخل التطبيق عند الاقتراب من فرع موثّق.",
        "An in-app reminder near a verified branch.",
      ),
    ],
    [
      "recommendations",
      t("التوصيات الشخصية", "Personalized recommendations"),
      t(
        "اقتراحات حسب اختياراتك ومشترياتك المؤهلة.",
        "Suggestions based on your preferences and eligible purchases.",
      ),
    ],
    [
      "promotions",
      t("الإشعارات الترويجية", "Promotional notifications"),
      t(
        "تسمح بإشعارات تحتوي على اقتراحات أو عروض.",
        "Allow notifications containing suggestions or offers.",
      ),
    ],
  ] as const;
  return (
    <Panel title={t("الموقع والإشعارات", "Location and notifications")}>
      <p>
        {t(
          "نحسب المسافة داخل المتصفح. يتم إرسال رقم الفرع فقط إذا كنت مفعّل التذكيرات.",
          "Distance is calculated in your browser. When reminders are enabled, only the branch ID is sent.",
        )}
      </p>
      <Failure error={error ?? save.error} />
      {loading && (
        <p role="status">{t("جاري تحميل الإعدادات…", "Loading settings…")}</p>
      )}
      {profile && (
        <div className="live-list">
          {controls.map(([key, label, description]) => (
            <label key={key} className="live-toggle">
              <input
                type="checkbox"
                checked={profile.preferences[key]}
                disabled={save.isPending}
                onChange={(event) => {
                  if (
                    !event.target.checked &&
                    (key === "locationEnabled" || key === "locationReminders")
                  )
                    monitor.stop();
                  save.mutate({ [key]: event.target.checked });
                }}
              />
              <span>
                {label}
                <small>{description}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      {!loading && !verified && (
        <p>
          {t(
            "إحداثيات الفروع تحتاج توثيقاً قبل استخدام القرب والاتجاهات.",
            "Branch coordinates need verification before proximity and directions are available.",
          )}
        </p>
      )}
      <p>
        {t("إذن المتصفح", "Browser permission")} ·{" "}
        {monitor.permission === "granted"
          ? t("مسموح", "Granted")
          : monitor.permission === "denied"
            ? t("مرفوض", "Denied")
            : monitor.permission === "prompt"
              ? t("يحتاج إذناً", "Permission required")
              : t("غير معروف", "Unknown")}
      </p>
      <p role="status">{t(...statuses[monitor.status])}</p>
      <div className="live-actions">
        <button
          disabled={!verified || !profile?.preferences.locationEnabled}
          onClick={() => monitor.begin(false)}
        >
          {t("تحقّق من موقعي", "Check my location")}
        </button>
        <button
          disabled={
            !verified ||
            !profile?.preferences.locationEnabled ||
            monitor.watching
          }
          onClick={() => monitor.begin(true)}
        >
          {t("ابدأ المراقبة", "Start monitoring")}
        </button>
        <button disabled={!monitor.watching} onClick={() => monitor.stop()}>
          {t("أوقف المراقبة", "Stop monitoring")}
        </button>
        <Link to="/app/branches">{t("عرض الفروع", "View branches")}</Link>
      </div>
    </Panel>
  );
}

export function BranchDirectory() {
  const t = useText();
  const { language } = useLanguage();
  const { branches, monitor, error, loading } = useLocationData();
  const ordered = [...branches].sort(
    (a, b) =>
      Number(b.id === monitor.nearest?.id) -
      Number(a.id === monitor.nearest?.id),
  );
  return (
    <Panel title={t("دليل الفروع", "Branch directory")}>
      <Failure error={error} />
      {loading && (
        <p role="status">{t("جاري تحميل الفروع…", "Loading branches…")}</p>
      )}
      {!loading && !branches.length && (
        <p>{t("لا توجد فروع متاحة.", "No branches are available.")}</p>
      )}
      <ul className="live-list">
        {ordered.map((row) => (
          <li id={row.id} key={row.id}>
            <h2>{row.name[language]}</h2>
            {monitor.nearest?.id === row.id && (
              <p>
                {t("المسافة بخط مستقيم", "Straight-line distance")} ·{" "}
                {Math.round(monitor.nearest.meters)} {t("م", "m")}
              </p>
            )}
            {row.coordinateStatus === "verified" && row.coordinates ? (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${row.coordinates.latitude}%2C${row.coordinates.longitude}`}
                rel="noreferrer"
                target="_blank"
              >
                {t("الاتجاهات إلى الفرع", "Directions to branch")}
              </a>
            ) : (
              <p>
                {t(
                  "موقع الفرع بانتظار التحقق.",
                  "Branch location awaits verification.",
                )}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Link to="/app/settings/location">
        {t("إعدادات الموقع", "Location settings")}
      </Link>
    </Panel>
  );
}

function noticeText(row: Notice, t: ReturnType<typeof useText>) {
  if (row.template === "nearby-first-cookie")
    return t(
      "في فرع عَ الطريق قريب منك. شوف الكوكي المقترحة مع قهوتك.",
      "An Atareeq branch is nearby. See your suggested cookie pairing.",
    );
  if (row.template === "nearby-repeat-cookie")
    return t(
      "في فرع عَ الطريق قريب منك. شوف اقتراح الكوكي اليوم.",
      "An Atareeq branch is nearby. See your cookie suggestion.",
    );
  return t("في فرع عَ الطريق قريب منك.", "An Atareeq branch is nearby.");
}

export function NotificationBell() {
  const t = useText();
  const count = useRemote<{ count: number }>(`${root}/unread`, true, 25_000);
  return (
    <NavLink to="/app/notifications">
      {t("الإشعارات", "Notifications")}
      {count.data?.count ? ` (${count.data.count})` : ""}
    </NavLink>
  );
}

export function Notifications() {
  const t = useText();
  const { language } = useLanguage();
  const { branches, profile } = useLocationData();
  const [page, setPage] = useState(1);
  const notices = useRemote<ApiPage<Notice>>(
    `${root}?page=${page}&limit=20`,
    true,
    25_000,
  );
  const [clear, setClear] = useState(false);
  const action = useMutation({
    mutationFn: ({ id, type }: { id?: string; type: "read" | "delete" }) => {
      const route = id ? (`${root}/${id}` as const) : root;
      return type === "read"
        ? request<void>(`${route}/read`, { method: "PATCH" })
        : request<void>(route, { method: "DELETE" });
    },
    onSuccess: (_result, variables) => {
      if (!variables.id && variables.type === "delete") {
        setClear(false);
        setPage(1);
      }
      return refreshNotices();
    },
  });
  const [eventError, setEventError] = useState<unknown>();
  return (
    <Panel title={t("الإشعارات", "Notifications")}>
      <Failure error={notices.error ?? action.error ?? eventError} />
      {notices.isPending && (
        <p role="status">
          {t("جاري تحميل الإشعارات…", "Loading notifications…")}
        </p>
      )}
      {notices.data && !notices.data.items.length && (
        <p>{t("لا توجد إشعارات هنا.", "There are no notifications here.")}</p>
      )}
      {Boolean(notices.data?.items.length) && (
        <div className="live-actions">
          <button
            disabled={action.isPending}
            onClick={() => action.mutate({ type: "read" })}
          >
            {t("تحديد الكل كمقروء", "Mark all as read")}
          </button>
          <button disabled={action.isPending} onClick={() => setClear(true)}>
            {t("مسح السجل", "Clear history")}
          </button>
        </div>
      )}
      {clear && (
        <div
          className="live-actions"
          role="group"
          aria-label={t("تأكيد المسح", "Confirm deletion")}
        >
          <p>{t("تمسح كل الإشعارات؟", "Delete all notifications?")}</p>
          <button
            disabled={action.isPending}
            onClick={() => action.mutate({ type: "delete" })}
          >
            {t("امسح الكل", "Delete all")}
          </button>
          <button onClick={() => setClear(false)}>
            {t("إلغاء", "Cancel")}
          </button>
        </div>
      )}
      <ul className="live-list">
        {notices.data?.items.map((row) => {
          const branch = branches.find((item) => item.id === row.branchId);
          const permitted =
            profile?.preferences.promotions &&
            profile.preferences.recommendations;
          return (
            <li key={row.id}>
              <h2>
                {noticeText(
                  permitted ? row : { ...row, template: "nearby-branch" },
                  t,
                )}
              </h2>
              <p>
                {branch?.name[language]} ·{" "}
                {new Date(row.createdAt).toLocaleString(
                  language === "ar" ? "ar-PS" : "en-GB",
                  { timeZone: "Asia/Hebron" },
                )}{" "}
                · {row.readAt ? t("مقروء", "Read") : t("غير مقروء", "Unread")}
              </p>
              <div className="live-actions">
                {branch && (
                  <Link
                    to={`/app/branches#${branch.id}`}
                    onClick={() =>
                      void notificationAction(row.id, "cta").catch(
                        setEventError,
                      )
                    }
                  >
                    {t("عرض الفرع", "View branch")}
                  </Link>
                )}
                {row.recommendationId && permitted && (
                  <Link
                    to={`/app/recommendations/${row.recommendationId}`}
                    onClick={() =>
                      void notificationAction(row.id, "cta").catch(
                        setEventError,
                      )
                    }
                  >
                    {t("عرض الاقتراح", "View suggestion")}
                  </Link>
                )}
                {!row.readAt && (
                  <button
                    disabled={action.isPending}
                    onClick={() => action.mutate({ id: row.id, type: "read" })}
                  >
                    {t("تحديد كمقروء", "Mark as read")}
                  </button>
                )}
                <button
                  disabled={action.isPending}
                  onClick={() => action.mutate({ id: row.id, type: "delete" })}
                >
                  {t("حذف", "Delete")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="live-actions">
        {page > 1 && (
          <button onClick={() => setPage(page - 1)}>
            {t("السابق", "Previous")}
          </button>
        )}
        {notices.data?.hasMore && (
          <button onClick={() => setPage(page + 1)}>
            {t("التالي", "Next")}
          </button>
        )}
      </div>
    </Panel>
  );
}
