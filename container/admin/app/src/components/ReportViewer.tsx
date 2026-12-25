import { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2, FileText, Search, Car, Settings, FileCheck, Scale, Wrench,
  Route, ClipboardList, Eye, Armchair, Gauge, Lightbulb, Monitor,
  ArrowLeft, List, ChevronLeft, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ─── Types ─── */

interface ReportViewerProps {
  baseUrl: string;
  token: string;
}

interface ElementFile {
  id: number;
  sectionType: string;
  filename: string;
  type: string;
}

interface StepFile {
  id: number;
  filename: string;
  type: string;
  stepType: string;
}

interface BodyElement {
  id: number;
  elementType: string;
  noDamage: boolean;
  seriousDamageTags: string[];
  noSeriousDamageTags: string[];
  note: string | null;
  audioNotes: string[];
  file: ElementFile | null;
  paintworkThicknessFrom?: number;
  paintworkThicknessTo?: number;
}

interface GenericElement {
  id: number;
  elementType: string;
  noDamage: boolean;
  seriousDamageTags: string[];
  noSeriousDamageTags: string[];
  note: string | null;
  audioNotes: string[];
  file: ElementFile | null;
}

interface Report {
  id: number;
  reportNumber: string;
  reportName: string;
  reportDate: string;
  isDraft: boolean;
  vin: string;
  createdAt: { date: string; timezone: string };
  updatedAt: { date: string; timezone: string } | null;
  carStep: {
    vin: string;
    unreadableVin: boolean;
    gosNumber: string;
    modelGenerationRestylingFrameId: number;
    uriListing: string | null;
    mileage: number;
    visuallyMileageNotMatchCondition: boolean;
    cityInspection: string;
    dateInspection: string;
    ownersCount: number | null;
    files: StepFile[];
  };
  characteristicsStep: {
    engineVolume: number;
    engineType: string;
    transmission: string;
    driveType: string;
    color: string;
    equipment: string;
    files: StepFile[];
  };
  documentReconciliationStep: {
    ownersCount: number;
    ownerFullNameMatchWithPtsOrSts: boolean;
    vinOnBodyMatchWithPtsOrSts: boolean;
    engineModelMatchWithPtsOrSts: boolean;
    files: StepFile[];
  };
  legalReviewStep: {
    id: number;
    files: StepFile[];
  };
  inspectionStep: {
    bodyPaintworkThicknessFrom: number;
    bodyPaintworkThicknessTo: number;
    bodyReinforcementPaintworkThicknessFrom: number;
    bodyReinforcementPaintworkThicknessTo: number;
    bodyElements: BodyElement[];
    bodyReinforcementElements: BodyElement[];
    glassElements: GenericElement[];
    interiorElements: GenericElement[];
    underHoodElements: GenericElement[];
    wheelsAndBrakesElements: GenericElement[];
    lightningElements: GenericElement[];
    computerDiagnosticsElements: GenericElement[];
    files: StepFile[];
  };
  testDriveStep: {
    testDriveIsIncluded: boolean;
    testDriveEngineTags: string[];
    testDriveEngineIsWorkingProperly: boolean;
    testDriveTransmissionTags: string[];
    testDriveTransmissionIsWorkingProperly: boolean;
    testDriveSteeringWheelTags: string[];
    testDriveSteeringWheelIsWorkingProperly: boolean;
    testDriveSuspensionInDriveTags: string[];
    testDriveSuspensionInDriveIsWorkingProperly: boolean;
    testDriveBrakesInDriveTags: string[];
    testDriveBrakesInDriveIsWorkingProperly: boolean;
    testDriveNote: string | null;
    files: StepFile[];
  };
  resultStep: {
    summaryInspectionNote: string;
    resultSpecialistNote: string;
    files: StepFile[];
  };
}

interface ReportListItem {
  id: number;
  reportNumber: string;
  reportName: string;
  reportDate: string;
  isDraft: boolean;
  vin: string;
}

interface ReportListResult {
  reports: ReportListItem[];
  pagination: { page: number; limit: number; total: number };
}

type SearchMode = "id" | "number" | "token";
type View = "search" | "list" | "detail";

/* ─── Labels ─── */

const ELEMENT_TYPE_LABELS: Record<string, string> = {
  hood: "Капот", frontBumper: "Передний бампер", rearBumper: "Задний бампер",
  leftFrontWing: "Левое переднее крыло", rightFrontWing: "Правое переднее крыло",
  leftRearWing: "Левое заднее крыло", rightRearWing: "Правое заднее крыло",
  leftFrontDoor: "Левая передняя дверь", rightFrontDoor: "Правая передняя дверь",
  leftRearDoor: "Левая задняя дверь", rightRearDoor: "Правая задняя дверь",
  trunk: "Крышка багажника", roof: "Крыша",
  underHood: "Подкапотное пространство", insideTrunk: "Внутри багажника",
  front_bumper: "Передний бампер", rear_bumper: "Задний бампер",
  front_left_fender: "Переднее левое крыло", front_right_fender: "Переднее правое крыло",
  rear_left_fender: "Заднее левое крыло", rear_right_fender: "Заднее правое крыло",
  front_left_door: "Передняя левая дверь", front_right_door: "Передняя правая дверь",
  rear_left_door: "Задняя левая дверь", rear_right_door: "Задняя правая дверь",
  left_sill: "Левый порог", right_sill: "Правый порог",
  frontLeftPillar: "Передняя левая стойка", frontRightPillar: "Передняя правая стойка",
  centerLeftPillar: "Центральная левая стойка", centerRightPillar: "Центральная правая стойка",
  rearLeftPillar: "Задняя левая стойка", rearRightPillar: "Задняя правая стойка",
  leftSideBeam: "Левый лонжерон", rightSideBeam: "Правый лонжерон",
  leftSill: "Левый порог", rightSill: "Правый порог",
  leftFrontMudguard: "Левый передний подкрылок", rightFrontMudguard: "Правый передний подкрылок",
  leftRearMudguard: "Левый задний подкрылок", rightRearMudguard: "Правый задний подкрылок",
  generalCondition: "Общее состояние",
  front: "Лобовое", frontLeft: "Переднее левое", frontRight: "Переднее правое",
  rearLeft: "Заднее левое", rearRight: "Заднее правое",
  sideLeft: "Боковое левое", sideRight: "Боковое правое", rear: "Заднее",
  frontSeats: "Передние сиденья", rearSeats: "Задние сиденья", ceiling: "Потолок",
  trunkCompartment: "Багажное отделение", steeringWheel: "Рулевое колесо",
  dashboard: "Приборная панель", instrumentCluster: "Комбинация приборов",
  centralMonitor: "Центральный монитор", climateControlUnit: "Блок климат-контроля",
  centerConsole: "Центральная консоль", gearSelectorArea: "Зона селектора КПП",
  buttonsLeftOfSteeringWheel: "Кнопки слева от руля",
  engine: "Двигатель", attachments: "Навесное оборудование", coolingSystem: "Система охлаждения",
  frontLeftWheel: "Переднее левое колесо", frontRightWheel: "Переднее правое колесо",
  rearLeftWheel: "Заднее левое колесо", rearRightWheel: "Заднее правое колесо",
  frontLights: "Передние фары", rearLights: "Задние фонари",
  daytimeRunningLights: "Дневные ходовые огни", fogLights: "Противотуманные фары",
  turnSignals: "Указатели поворота", brakeLights: "Стоп-сигналы",
  numberPlateLights: "Подсветка номера",
  obdScan: "OBD-сканирование", errorCodes: "Коды ошибок",
};

const DAMAGE_TAG_LABELS: Record<string, string> = {
  repainted: "Перекрашено", minor_chip: "Мелкий скол", requires_attention: "Требует внимания",
  minor_wear: "Незначительный износ", dent: "Вмятина", scratch: "Царапина",
  crack: "Трещина", replaced: "Заменено", rust: "Коррозия",
};

const SEARCH_CONFIG: Record<SearchMode, { label: string; placeholder: string }> = {
  id: { label: "По ID", placeholder: "37" },
  number: { label: "По номеру", placeholder: "A126574" },
  token: { label: "По токену", placeholder: "eyJhbGciOi..." },
};

/* ─── Primitives ─── */

function CheckIcon({ ok }: { ok: boolean }) {
  return (
    <span className={cn("text-xs font-medium", ok ? "text-primary" : "text-destructive")}>
      {ok ? "✓ Да" : "✗ Нет"}
    </span>
  );
}

function SectionCard({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/30">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-card-foreground">{title}</h3>
      </div>
      <div className="p-4 space-y-2 text-sm">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-1 gap-4">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-card-foreground font-medium text-right">{value}</span>
    </div>
  );
}

function DamageTags({ serious, nonSerious }: { serious: string[]; nonSerious: string[] }) {
  if (!serious.length && !nonSerious.length) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {serious.map((tag) => (
        <Badge key={tag} variant="destructive" className="text-[10px] px-1.5 py-0">
          {DAMAGE_TAG_LABELS[tag] || tag}
        </Badge>
      ))}
      {nonSerious.map((tag) => (
        <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">
          {DAMAGE_TAG_LABELS[tag] || tag}
        </Badge>
      ))}
    </div>
  );
}

function ElementCard({ el, showThickness }: { el: BodyElement | GenericElement; showThickness?: boolean }) {
  return (
    <div className="rounded-lg border border-border p-3 space-y-1">
      <div className="flex justify-between items-center">
        <span className="font-medium">{ELEMENT_TYPE_LABELS[el.elementType] || el.elementType}</span>
        <CheckIcon ok={el.noDamage} />
      </div>
      <DamageTags serious={el.seriousDamageTags} nonSerious={el.noSeriousDamageTags} />
      {showThickness && "paintworkThicknessFrom" in el && el.paintworkThicknessFrom != null && (
        <Row label="Толщина ЛКП" value={`${el.paintworkThicknessFrom}–${el.paintworkThicknessTo} мкм`} />
      )}
      {el.file && <Row label="Файл" value={`${el.file.filename} (${el.file.type})`} />}
      {el.note && <Row label="Примечание" value={el.note} />}
      {el.audioNotes?.length > 0 && <Row label="Аудио" value={`${el.audioNotes.length} запись(ей)`} />}
    </div>
  );
}

function ElementsBlock({ title, elements, showThickness }: { title: string; elements: (BodyElement | GenericElement)[]; showThickness?: boolean }) {
  if (!elements?.length) return null;
  return (
    <div className="pt-2 space-y-2">
      {title && <p className="text-xs font-medium text-muted-foreground">{title}</p>}
      {elements.map((el) => (
        <ElementCard key={el.id} el={el} showThickness={showThickness} />
      ))}
    </div>
  );
}

/* ─── Report Detail ─── */

function ReportDetail({ report }: { report: Report }) {
  return (
    <div className="space-y-4 animate-slide-up">
      {/* Header */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-base font-semibold text-card-foreground">{report.reportName}</h2>
              <Badge variant={report.isDraft ? "secondary" : "default"} className="text-xs">
                {report.isDraft ? "Черновик" : "Готов"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              №{report.reportNumber} · {report.reportDate} · VIN: {report.vin}
            </p>
          </div>
          <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
        </div>
      </div>

      <SectionCard title="Автомобиль" icon={Car}>
        <Row label="VIN" value={report.carStep.vin} />
        <Row label="Гос. номер" value={report.carStep.gosNumber} />
        <Row label="Пробег" value={`${report.carStep.mileage?.toLocaleString()} км`} />
        <Row label="Город осмотра" value={report.carStep.cityInspection} />
        <Row label="Дата осмотра" value={report.carStep.dateInspection} />
        {report.carStep.ownersCount != null && <Row label="Владельцев" value={report.carStep.ownersCount} />}
        <Row label="VIN нечитаемый" value={<CheckIcon ok={!report.carStep.unreadableVin} />} />
        {report.carStep.uriListing && (
          <Row label="Листинг" value={<a href={report.carStep.uriListing} target="_blank" rel="noreferrer" className="text-primary underline">Ссылка</a>} />
        )}
      </SectionCard>

      <SectionCard title="Характеристики" icon={Settings}>
        <Row label="Двигатель" value={`${report.characteristicsStep.engineVolume}л ${report.characteristicsStep.engineType}`} />
        <Row label="КПП" value={report.characteristicsStep.transmission} />
        <Row label="Привод" value={report.characteristicsStep.driveType} />
        <Row label="Цвет" value={report.characteristicsStep.color} />
        <Row label="Комплектация" value={report.characteristicsStep.equipment} />
      </SectionCard>

      <SectionCard title="Сверка документов" icon={FileCheck}>
        <Row label="Кол-во владельцев" value={report.documentReconciliationStep.ownersCount} />
        <Row label="ФИО совпадает с ПТС/СТС" value={<CheckIcon ok={report.documentReconciliationStep.ownerFullNameMatchWithPtsOrSts} />} />
        <Row label="VIN совпадает с ПТС/СТС" value={<CheckIcon ok={report.documentReconciliationStep.vinOnBodyMatchWithPtsOrSts} />} />
        <Row label="Модель двигателя совпадает" value={<CheckIcon ok={report.documentReconciliationStep.engineModelMatchWithPtsOrSts} />} />
      </SectionCard>

      <SectionCard title="Юридическая проверка" icon={Scale}>
        <Row label="ID проверки" value={report.legalReviewStep.id} />
        {report.legalReviewStep.files?.length > 0 && (
          <div className="pt-1 space-y-1">
            {report.legalReviewStep.files.map((f) => (
              <Row key={f.id} label="Документ" value={`${f.filename} (${f.type})`} />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Осмотр кузова" icon={Wrench}>
        <Row label="Толщина ЛКП кузова" value={`${report.inspectionStep.bodyPaintworkThicknessFrom}–${report.inspectionStep.bodyPaintworkThicknessTo} мкм`} />
        <Row label="Толщина ЛКП усилителей" value={`${report.inspectionStep.bodyReinforcementPaintworkThicknessFrom}–${report.inspectionStep.bodyReinforcementPaintworkThicknessTo} мкм`} />
        <ElementsBlock title="Элементы кузова" elements={report.inspectionStep.bodyElements} showThickness />
        <ElementsBlock title="Усилители кузова" elements={report.inspectionStep.bodyReinforcementElements} showThickness />
      </SectionCard>

      {report.inspectionStep.glassElements?.length > 0 && (
        <SectionCard title="Остекление" icon={Eye}>
          <ElementsBlock title="" elements={report.inspectionStep.glassElements} />
        </SectionCard>
      )}

      {report.inspectionStep.interiorElements?.length > 0 && (
        <SectionCard title="Интерьер" icon={Armchair}>
          <ElementsBlock title="" elements={report.inspectionStep.interiorElements} />
        </SectionCard>
      )}

      {report.inspectionStep.underHoodElements?.length > 0 && (
        <SectionCard title="Подкапотное пространство" icon={Gauge}>
          <ElementsBlock title="" elements={report.inspectionStep.underHoodElements} />
        </SectionCard>
      )}

      {report.inspectionStep.wheelsAndBrakesElements?.length > 0 && (
        <SectionCard title="Колёса и тормоза" icon={Settings}>
          <ElementsBlock title="" elements={report.inspectionStep.wheelsAndBrakesElements} />
        </SectionCard>
      )}

      {report.inspectionStep.lightningElements?.length > 0 && (
        <SectionCard title="Освещение" icon={Lightbulb}>
          <ElementsBlock title="" elements={report.inspectionStep.lightningElements} />
        </SectionCard>
      )}

      {report.inspectionStep.computerDiagnosticsElements?.length > 0 && (
        <SectionCard title="Компьютерная диагностика" icon={Monitor}>
          <ElementsBlock title="" elements={report.inspectionStep.computerDiagnosticsElements} />
        </SectionCard>
      )}

      <SectionCard title="Тест-драйв" icon={Route}>
        <Row label="Проведён" value={<CheckIcon ok={report.testDriveStep.testDriveIsIncluded} />} />
        {report.testDriveStep.testDriveIsIncluded && (
          <>
            <Row label="Двигатель исправен" value={<CheckIcon ok={report.testDriveStep.testDriveEngineIsWorkingProperly} />} />
            <Row label="КПП исправна" value={<CheckIcon ok={report.testDriveStep.testDriveTransmissionIsWorkingProperly} />} />
            <Row label="Руль исправен" value={<CheckIcon ok={report.testDriveStep.testDriveSteeringWheelIsWorkingProperly} />} />
            <Row label="Подвеска исправна" value={<CheckIcon ok={report.testDriveStep.testDriveSuspensionInDriveIsWorkingProperly} />} />
            <Row label="Тормоза исправны" value={<CheckIcon ok={report.testDriveStep.testDriveBrakesInDriveIsWorkingProperly} />} />
            {report.testDriveStep.testDriveNote && <Row label="Примечание" value={report.testDriveStep.testDriveNote} />}
          </>
        )}
      </SectionCard>

      <SectionCard title="Итог" icon={ClipboardList}>
        <div className="space-y-2">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Заключение по осмотру</p>
            <p className="text-sm text-card-foreground">{report.resultStep.summaryInspectionNote || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Рекомендация специалиста</p>
            <p className="text-sm text-card-foreground">{report.resultStep.resultSpecialistNote || "—"}</p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

/* ─── Main Component ─── */

export default function ReportViewer({ baseUrl, token }: ReportViewerProps) {
  const [view, setView] = useState<View>("search");
  const [searchMode, setSearchMode] = useState<SearchMode>("id");
  const [searchValue, setSearchValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listResult, setListResult] = useState<ReportListResult | null>(null);
  const [listPage, setListPage] = useState(1);
  const [filterDraft, setFilterDraft] = useState<"all" | "draft" | "completed">("all");

  

  const rpcCall = useCallback(async (method: string, params: Record<string, unknown>) => {
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: 1, method, params }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || "RPC error");
    if (data.errors?.length) throw new Error(data.errors.map((e: { message: string }) => e.message).join("; "));
    return data.result;
  }, [baseUrl, token]);

  const fetchReport = useCallback(async (mode: SearchMode, value: string) => {
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      let result;
      if (mode === "token") {
        const url = baseUrl.replace(/\/+$/, "");
        if (!url) throw new Error("Укажите Base URL");
        // Shared report uses port 8090
        const parsedUrl = new URL(url);
        parsedUrl.port = "8090";
        const sharedBase = parsedUrl.origin;
        const res = await fetch(`${sharedBase}/api/v1/shared/report?token=${encodeURIComponent(value)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        const data = await res.json();
        result = data.result || data;
      } else if (mode === "number") {
        if (!baseUrl || !token) throw new Error("Укажите Base URL и Token");
        result = await rpcCall("Storage.ViewSpecialistReport", { reportNumber: value });
      } else {
        if (!baseUrl || !token) throw new Error("Укажите Base URL и Token");
        result = await rpcCall("Storage.ViewSpecialistReport", { id: Number(value) });
      }
      if (!result?.id) throw new Error("Отчёт не найден");
      setReport(result);
      setView("detail");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, [baseUrl, token, rpcCall]);

  const fetchList = useCallback(async (page = 1, draft = filterDraft) => {
    if (!baseUrl || !token) return;
    setListLoading(true);
    setListError(null);
    try {
      const params: Record<string, unknown> = { page, limit: 20 };
      if (draft === "draft") params.isDraft = true;
      if (draft === "completed") params.isDraft = false;
      const result = await rpcCall("Storage.GetSpecialistReport", params);
      if (!result) throw new Error("Пустой результат");
      setListResult(result);
      setListPage(page);
      setView("list");
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "Ошибка загрузки");
    } finally {
      setListLoading(false);
    }
  }, [baseUrl, token, filterDraft, rpcCall]);

  const handleSearch = () => {
    if (!searchValue.trim()) return;
    fetchReport(searchMode, searchValue.trim());
  };

  const goBack = () => {
    setReport(null);
    setError(null);
    setView(listResult ? "list" : "search");
  };

  const totalPages = listResult ? Math.ceil(listResult.pagination.total / listResult.pagination.limit) : 0;

  /* ── Detail View ── */
  if (view === "detail" && report) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" className="h-8 text-xs gap-1.5 -ml-2" onClick={goBack}>
          <ArrowLeft className="h-3.5 w-3.5" />
          {listResult ? "К списку" : "Назад"}
        </Button>
        <ReportDetail report={report} />
      </div>
    );
  }

  /* ── List View ── */
  if (view === "list" && listResult) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" className="h-8 text-xs gap-1.5 -ml-2" onClick={() => { setView("search"); setListResult(null); }}>
          <ArrowLeft className="h-3.5 w-3.5" />
          К поиску
        </Button>

        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden animate-slide-up">
          {/* List header with filters */}
          <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-card-foreground">
              Отчёты
              <span className="ml-1.5 text-muted-foreground font-normal">({listResult.pagination.total})</span>
            </h3>
            <div className="flex gap-1">
              {(["all", "completed", "draft"] as const).map((f) => (
                <Button
                  key={f}
                  variant={filterDraft === f ? "default" : "ghost"}
                  size="sm"
                  className="h-7 text-[11px] px-2.5"
                  onClick={() => { setFilterDraft(f); fetchList(1, f); }}
                >
                  {f === "all" ? "Все" : f === "draft" ? "Черновики" : "Готовые"}
                </Button>
              ))}
            </div>
          </div>

          {/* Items */}
          <div className="divide-y divide-border">
            {listResult.reports.length === 0 && (
              <p className="px-4 py-8 text-sm text-muted-foreground text-center">Отчёты не найдены</p>
            )}
            {listResult.reports.map((r) => (
              <button
                key={r.id}
                className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors flex items-center justify-between gap-3 group"
                onClick={() => {
                  setSearchValue(String(r.id));
                  setSearchMode("id");
                  fetchReport("id", String(r.id));
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-card-foreground truncate group-hover:text-primary transition-colors">
                      {r.reportName}
                    </span>
                    <Badge variant={r.isDraft ? "secondary" : "default"} className="text-[10px] px-1.5 py-0 shrink-0">
                      {r.isDraft ? "Черновик" : "Готов"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    №{r.reportNumber} · {r.reportDate} · VIN: {r.vin}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-border flex items-center justify-center gap-3">
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={listPage <= 1} onClick={() => fetchList(listPage - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">{listPage} / {totalPages}</span>
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={listPage >= totalPages} onClick={() => fetchList(listPage + 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>

        {listError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{listError}</div>
        )}
      </div>
    );
  }

  /* ── Search View (default) ── */
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-4 space-y-4">
          {/* Unified search row */}
          <div className="flex gap-2">
            <Select value={searchMode} onValueChange={(v) => setSearchMode(v as SearchMode)}>
              <SelectTrigger className="w-[140px] h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(SEARCH_CONFIG) as [SearchMode, { label: string }][]).map(([key, { label }]) => (
                  <SelectItem key={key} value={key}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder={SEARCH_CONFIG[searchMode].placeholder}
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="h-9 text-sm bg-background flex-1"
            />
            <Button onClick={handleSearch} disabled={loading || !searchValue.trim()} size="sm" className="h-9 gap-1.5 px-4">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Найти
            </Button>
          </div>

        </div>

        {/* List button */}
        <div className="px-4 py-3 border-t border-border bg-muted/20 flex items-center">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-card-foreground"
            onClick={() => fetchList(1)}
            disabled={listLoading || !baseUrl || !token}
          >
            {listLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <List className="h-3.5 w-3.5" />}
            Все отчёты
          </Button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
      )}
    </div>
  );
}
