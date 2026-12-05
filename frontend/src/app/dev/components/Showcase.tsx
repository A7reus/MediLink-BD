"use client";

import { useState, type ReactNode } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { BloodGroupPicker, type BloodGroupValue } from "@/components/ui/BloodGroup";
import { BloodRequestCard, DonorResponseCard, type DonorResponseStatus } from "@/components/ui/BloodCards";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, type ButtonVariant } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Chip } from "@/components/ui/Chip";
import { LineItem, SelectedMedicineSummary } from "@/components/ui/Commerce";
import {
  ChartLegendItem,
  Kpi,
  Pagination,
  Table,
  TableCell,
  TableHeaderCell,
} from "@/components/ui/DataDisplay";
import { DemoRoleSwitcher } from "@/components/ui/DemoRoleSwitcher";
import { DemoTag } from "@/components/ui/DemoTag";
import { ConfirmDialog, DialogPanel } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, SelectField } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageSwitch, type Lang } from "@/components/ui/LanguageSwitch";
import { LocationPicker } from "@/components/ui/LocationPicker";
import {
  DonorZone,
  MapAttribution,
  MapControls,
  MapListToggle,
  RadiusRing,
} from "@/components/ui/MapOverlays";
import { MapPin } from "@/components/ui/MapPin";
import { MedicineSuggestion } from "@/components/ui/MedicineSuggestion";
import { OptionCard } from "@/components/ui/OptionCard";
import { PharmacyCard } from "@/components/ui/PharmacyCard";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { Radio, RadioGroup } from "@/components/ui/Radio";
import { RadiusSlider, type RadiusKm } from "@/components/ui/RadiusSlider";
import { SearchBar } from "@/components/ui/SearchBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet, SheetHeader } from "@/components/ui/Sheet";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { INSTITUTION_SIDEBAR, PHARMACY_SIDEBAR, StaffSidebar } from "@/components/ui/StaffSidebar";
import { StaffTopBar } from "@/components/ui/StaffTopBar";
import { TabBar } from "@/components/ui/TabBar";
import { Tabs } from "@/components/ui/Tabs";
import { Timeline } from "@/components/ui/Timeline";
import { Toast } from "@/components/ui/Toast";
import { Toggle } from "@/components/ui/Toggle";
import { Tooltip, TooltipBubble } from "@/components/ui/Tooltip";
import { TotalsRow } from "@/components/ui/TotalsRow";
import { UnitsProgress } from "@/components/ui/UnitsProgress";
import { Upload } from "@/components/ui/Upload";
import { WebHeader } from "@/components/ui/WebHeader";
import { LiveMapShowcase } from "./LiveMapShowcase";

/* ---------------------------------------------------------------- layout helpers */

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-(--ml-space-24) border-t border-(--ml-border-default) py-(--ml-space-40)"
    >
      <h2 id={id} className="t-d-h2 text-(--ml-text-primary)">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Group({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className="flex flex-col gap-(--ml-space-12)">
      <h3 className="t-s-label tracking-wide text-(--ml-text-secondary) uppercase">{title}</h3>
      <div className={className ?? "flex flex-wrap items-start gap-(--ml-space-16)"}>{children}</div>
    </div>
  );
}

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "quiet", "danger"];
const BADGES: Array<[BadgeTone, string]> = [
  ["success", "In stock"],
  ["warning", "Low stock"],
  ["critical", "Expired"],
  ["info", "Info"],
  ["neutral", "Pending"],
  ["brand", "Verified (demo)"],
];
const DONOR_STATUSES: DonorResponseStatus[] = [
  "accepted",
  "scheduled",
  "screening",
  "confirmed",
  "withdrawn",
];

const DENSITY_ROWS = [
  { product: "Paracetamol 500 mg", batch: "B-2411", available: 20, price: "৳2" },
  { product: "ORS sachet", batch: "B-ORS77", available: 120, price: "৳6" },
  { product: "Metformin 500 mg", batch: "B-MTF40", available: 6, price: "৳4" },
];

function DensityTable({ caption }: { caption: string }) {
  return (
    <Table caption={caption} className="rounded-(--ml-radius-md) border border-(--ml-border-staff)">
      <thead>
        <tr>
          <TableHeaderCell>Product</TableHeaderCell>
          <TableHeaderCell>Batch</TableHeaderCell>
          <TableHeaderCell align="right">Available</TableHeaderCell>
          <TableHeaderCell align="right">Price</TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {DENSITY_ROWS.map((r) => (
          <tr key={r.batch}>
            <TableCell kind="strong" rowHeader>
              {r.product}
            </TableCell>
            <TableCell kind="muted">{r.batch}</TableCell>
            <TableCell kind="numeric">{r.available}</TableCell>
            <TableCell kind="numeric">{r.price}</TableCell>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/* ---------------------------------------------------------------- showcase */

export function Showcase() {
  const [chip, setChip] = useState("open");
  const [segment, setSegment] = useState<"list" | "map">("list");
  const [tab, setTab] = useState<"active" | "past" | "cancelled">("active");
  const [lang, setLang] = useState<Lang>("en");
  const [qty, setQty] = useState(20);
  const [checked, setChecked] = useState(true);
  const [radio, setRadio] = useState<"pickup" | "delivery" | null>("pickup");
  const [toggle, setToggle] = useState(true);
  const [group, setGroup] = useState<BloodGroupValue | null>("B+");
  const [radius, setRadius] = useState<RadiusKm>(5);
  const [selectedPharmacy, setSelectedPharmacy] = useState("Lazz Pharma");
  const [page, setPage] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <main className="mx-auto flex max-w-[1312px] flex-col px-(--ml-space-16) pb-(--ml-space-64) sm:px-(--ml-space-24)">
      <header className="flex flex-col gap-(--ml-space-8) py-(--ml-space-40)">
        <p className="t-s-label text-(--ml-text-secondary) uppercase">Dev only · not indexed</p>
        <h1 className="t-d-h1 text-(--ml-text-primary)">MediLink BD component reference</h1>
        <p className="t-d-body max-w-[720px] text-(--ml-text-secondary)">
          Every primitive in <code>src/components/ui</code> with its Figma variants and states. Hover, pressed
          and focus are live CSS states: hover or Tab through the board to see them.
        </p>
        <nav aria-label="Sections" className="flex flex-wrap gap-(--ml-space-8) pt-(--ml-space-8)">
          {[
            ["actions", "Actions"],
            ["inputs", "Inputs"],
            ["navigation", "Navigation"],
            ["discovery", "Discovery & commerce"],
            ["live-map", "Live map"],
            ["blood", "Blood network"],
            ["staff-data", "Staff data"],
            ["feedback", "System & feedback"],
            ["global-states", "Global states"],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="t-m-label text-(--ml-text-brand) underline-offset-2 hover:underline"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      {/* ------------------------------------------------------------ 12:* Actions */}
      <Section id="actions" title="Actions & primitives">
        {(["comfortable", "compact"] as const).map((size) => (
          <Group key={size} title={`Button · ${size}`}>
            {VARIANTS.map((v) => (
              <Button key={v} variant={v} size={size} icon="search">
                {v[0].toUpperCase() + v.slice(1)}
              </Button>
            ))}
            <Button size={size} disabled icon="search">
              Disabled
            </Button>
            <Button size={size} loading>
              Loading
            </Button>
          </Group>
        ))}
        <Group title="Icon button">
          {(["outline", "ghost", "brand"] as const).map((v) => (
            <IconButton key={v} variant={v} icon="filter" label={`Filter (${v})`} />
          ))}
          {(["outline", "ghost", "brand"] as const).map((v) => (
            <IconButton
              key={`c-${v}`}
              variant={v}
              size="compact"
              icon="filter"
              label={`Filter (${v}, compact)`}
            />
          ))}
          <IconButton icon="filter" label="Filter (disabled)" disabled />
        </Group>
        <Group title="Badge">
          {BADGES.map(([tone, label]) => (
            <Badge key={tone} tone={tone}>
              {label}
            </Badge>
          ))}
          <Badge tone="neutral" showIcon={false}>
            No icon
          </Badge>
          <DemoTag />
        </Group>
        <Group title="Filter chip">
          {[
            ["open", "Open now"],
            ["delivery", "Delivery"],
            ["verified", "Verified"],
          ].map(([value, label]) => (
            <Chip key={value} selected={chip === value} onClick={() => setChip(value)}>
              {label}
            </Chip>
          ))}
          <Chip icon="filter">With icon</Chip>
        </Group>
        <Group title="Segmented control · tabs">
          <SegmentedControl
            aria-label="Results view"
            value={segment}
            onChange={setSegment}
            options={[
              { value: "list", label: "List", icon: "list" },
              { value: "map", label: "Map", icon: "map" },
            ]}
          />
          <Tabs
            aria-label="Orders"
            value={tab}
            onChange={setTab}
            items={[
              { value: "active", label: "Active", count: 2 },
              { value: "past", label: "Past" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
        </Group>
        <Group
          title="Language · location · avatar"
          className="flex flex-wrap items-center gap-(--ml-space-16)"
        >
          <LanguageSwitch lang={lang} onChange={setLang} />
          <LocationPicker area="Dhanmondi, Dhaka" />
          <Avatar initials="RA" label="Rahim Ahmed" />
          <Avatar type="masked" initials="D" label="Donor D01" />
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 14:* Inputs */}
      <Section id="inputs" title="Inputs">
        <Group title="Text field" className="grid gap-(--ml-space-16) sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Full name" placeholder="e.g. Rahim Ahmed" helper="As on your NID" />
          <Field label="Phone" prefix="+880" inputType="tel" placeholder="1XXX-XXXXXX" />
          <Field label="Needed by" fieldType="date" inputType="date" />
          <Field label="Search" fieldType="search" leadingIcon="search" placeholder="Medicine or pharmacy" />
          <Field label="Quantity" defaultValue="0" error="Enter at least 1" />
          <Field label="Facility" defaultValue="Dhaka Medical College" disabled />
          <SelectField label="Blood group" placeholder="Select group" defaultValue="">
            <option value="B+">B+</option>
            <option value="O-">O−</option>
          </SelectField>
        </Group>
        <Group title="Search bar">
          <SearchBar className="w-full max-w-[560px]" onScan={() => undefined} />
        </Group>
        <Group title="Quantity stepper" className="flex flex-wrap items-center gap-(--ml-space-16)">
          <QuantityStepper value={qty} onChange={setQty} unit="tablets" />
          <QuantityStepper value={1} onChange={() => undefined} unit="strips" label="Strips" />
          <QuantityStepper value={3} onChange={() => undefined} unit="bottles" label="Bottles" disabled />
        </Group>
        <Group title="Checkbox · radio · toggle" className="grid gap-(--ml-space-16) sm:grid-cols-3">
          <div className="flex flex-col gap-(--ml-space-8)">
            <Checkbox
              label="Remember this pharmacy"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <Checkbox label="Unchecked" />
            <Checkbox label="Disabled" disabled />
            <Checkbox label="Disabled checked" disabled defaultChecked />
          </div>
          <div className="flex flex-col gap-(--ml-space-8)">
            <RadioGroup
              name="fulfil"
              legend="Fulfilment"
              value={radio}
              onChange={setRadio}
              options={[
                { value: "pickup", label: "Pickup" },
                { value: "delivery", label: "Delivery" },
              ]}
            />
            <Radio name="radio-disabled" label="Disabled" disabled />
          </div>
          <div className="flex flex-col">
            <Toggle
              checked={toggle}
              onChange={setToggle}
              label="Available to donate"
              description="Visible to verified facilities"
            />
            <Toggle checked={false} onChange={() => undefined} label="Off" />
            <Toggle checked onChange={() => undefined} label="Disabled on" disabled />
            <Toggle checked={false} onChange={() => undefined} label="Disabled off" disabled />
          </div>
        </Group>
        <Group title="Option card" className="grid gap-(--ml-space-12) sm:grid-cols-2">
          <OptionCard
            name="fulfil-card"
            icon="store"
            title="Pickup"
            description="Ready in 20 min"
            meta="Free"
            defaultChecked
          />
          <OptionCard
            name="fulfil-card"
            icon="delivery"
            title="Home delivery"
            description="45–60 min"
            meta="৳60"
          />
        </Group>
        <Group title="Upload">
          <Upload className="w-full max-w-[360px]" onSelect={() => undefined} />
          <Upload className="w-full max-w-[360px]" state="uploaded" />
        </Group>
        <Group title="Blood group · radius">
          <BloodGroupPicker aria-label="Blood group" value={group} onChange={setGroup} />
          <RadiusSlider className="w-full max-w-[360px]" value={radius} onChange={setRadius} />
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 15:* Navigation */}
      <Section id="navigation" title="Navigation">
        <Group title="Web header (≥ 600 px; compact bar below 1024 px)" className="block">
          <div className="overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-default)">
            <WebHeader
              active="medicines"
              area="Dhanmondi, Dhaka"
              lang={lang}
              onLangChange={setLang}
              initials="RA"
            />
          </div>
        </Group>
        <Group title="Tab bar (patient, < 600 px)" className="block">
          <div className="max-w-[390px] overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-default)">
            <TabBar active="home" fixed={false} />
          </div>
        </Group>
        <Group title="Demo role switcher" className="flex flex-wrap items-center gap-(--ml-space-16)">
          <DemoRoleSwitcher role="patient" />
          <DemoRoleSwitcher role="pharmacy" size="mini" />
        </Group>
        <Group title="Staff top bar" className="block">
          <div className="overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff)">
            <StaffTopBar
              portal="Pharmacy"
              title="Inventory"
              caption="Lazz Pharma · Dhanmondi"
              user={{ initials: "NK", name: "Nusrat Karim", role: "Pharmacist" }}
            />
          </div>
        </Group>
        <Group title="Staff sidebar · full (≥ 1280) and rail (1024–1279)">
          <div className="h-[720px] overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff)">
            <StaffSidebar data={PHARMACY_SIDEBAR} active="inventory" className="h-full" />
          </div>
          <div className="h-[720px] overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff)">
            <StaffSidebar data={INSTITUTION_SIDEBAR} active="requests" className="h-full" />
          </div>
          <div className="h-[720px] overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff)">
            <StaffSidebar data={PHARMACY_SIDEBAR} active="inventory" collapsed className="h-full" />
          </div>
        </Group>
        <Group title="Breadcrumbs">
          <Breadcrumbs
            items={[
              { label: "Inventory", href: "/pharmacy/inventory" },
              { label: "Paracetamol 500 mg", href: "/pharmacy/inventory" },
              { label: "Batch B-2411" },
            ]}
          />
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 16:* Discovery */}
      <Section id="discovery" title="Discovery, maps & commerce">
        <Group title="Pharmacy card" className="grid gap-(--ml-space-12) md:grid-cols-2">
          {(
            [
              ["Lazz Pharma", "full", "In stock · 20+ tablets", "Home delivery · 45 min"],
              ["Tamanna Pharmacy", "partial", "Only 8 tablets left", null],
              ["Popular Pharma", "none", "Out of stock", null],
              ["Shifa Drug House", "stale", "Stock may be outdated", "Home delivery · 60 min"],
            ] as const
          ).map(([name, availability, stock, delivery], i) => (
            <PharmacyCard
              key={name}
              name={name}
              distance={`${(0.6 + i * 0.7).toFixed(1)} km`}
              price="৳2"
              availability={availability}
              stockLabel={stock}
              delivery={delivery}
              updated={availability === "stale" ? "Updated 2 d ago" : "Updated 12 min ago"}
              selected={selectedPharmacy === name}
              onSelect={() => setSelectedPharmacy(name)}
            />
          ))}
        </Group>
        <Group title="Map pins & overlays" className="block">
          <div className="relative h-[360px] overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-subtle)">
            <div className="absolute top-[40px] left-[40px] flex flex-wrap items-end gap-(--ml-space-24)">
              <MapPin
                type="full"
                label="৳2"
                accessibleName="Lazz Pharma, in stock, ৳2"
                onClick={() => undefined}
              />
              <MapPin
                type="partial"
                label="৳2"
                accessibleName="Tamanna Pharmacy, low stock"
                onClick={() => undefined}
              />
              <MapPin type="unavailable" label="—" accessibleName="Popular Pharma, out of stock" />
              <MapPin type="selected" label="৳2" accessibleName="Lazz Pharma, selected" />
              <MapPin type="hospital" accessibleName="Dhaka Medical College Hospital" />
              <MapPin type="user" accessibleName="Your location" />
            </div>
            <div className="absolute bottom-[40px] left-[40px] flex items-end gap-(--ml-space-24)">
              <RadiusRing label="5 km" size={140} />
              <DonorZone label="approx. 2–4 km zone" size={140} />
            </div>
            <MapListToggle
              className="absolute top-(--ml-space-12) right-(--ml-space-12)"
              value={segment}
              onChange={setSegment}
            />
            <MapControls className="absolute right-(--ml-space-12) bottom-[48px]" />
            <MapAttribution className="absolute right-0 bottom-0" />
          </div>
        </Group>
        <Group title="Medicine suggestion" className="block">
          <div
            role="listbox"
            aria-label="Suggestions"
            className="flex max-w-[420px] flex-col gap-(--ml-space-4)"
          >
            <MedicineSuggestion title="Napa 500 mg" detail="Paracetamol · tablet" />
            <MedicineSuggestion title="Napa Extra" detail="Paracetamol + caffeine · tablet" selected />
            <MedicineSuggestion
              type="spelling"
              title="Did you mean “Napa”?"
              detail="Pharmacist confirms before substituting"
            />
          </div>
        </Group>
        <Group
          title="Selected medicine · line item · totals"
          className="grid gap-(--ml-space-24) md:grid-cols-2"
        >
          <SelectedMedicineSummary
            medicine="Napa 500 mg · 20 tablets"
            query="You searched “napa”"
            onEdit={() => undefined}
          />
          <div className="flex flex-col">
            <LineItem item="Napa 500 mg" detail="20 tablets · ৳2 each" amount="৳40" />
            <dl className="m-0 flex flex-col">
              <TotalsRow label="Subtotal" value="৳40" />
              <TotalsRow label="Delivery" value="৳60" />
              <TotalsRow label="Total (pay at pickup)" value="৳100" emphasis="total" />
            </dl>
          </div>
        </Group>
        <Group title="Timeline">
          <Timeline
            label="Order status"
            className="max-w-[360px]"
            steps={[
              { status: "done", title: "Order placed", time: "10:02 am" },
              { status: "done", title: "Pharmacy confirmed", time: "10:05 am" },
              { status: "current", title: "Packing", time: "Now" },
              { status: "upcoming", title: "Ready for pickup" },
            ]}
          />
          <Timeline
            label="Failed order status"
            className="max-w-[360px]"
            steps={[
              { status: "done", title: "Order placed", time: "10:02 am" },
              { status: "failed", title: "Pharmacy declined", time: "10:09 am" },
            ]}
          />
        </Group>
      </Section>

      {/* ------------------------------------------------------------ U2 live map engine */}
      <Section id="live-map" title="Live map">
        <LiveMapShowcase />
      </Section>

      {/* ------------------------------------------------------------ 17:* Blood */}
      <Section id="blood" title="Blood network">
        <Group title="Blood request card" className="grid gap-(--ml-space-12) md:grid-cols-2">
          <BloodRequestCard
            state="incoming"
            group="B+"
            title="1 unit needed for surgery"
            facility="Dhaka Medical College Hospital · ~3 km"
            deadline="Needed by 6:00 pm today"
            onAccept={() => undefined}
            onDecline={() => undefined}
          />
          <BloodRequestCard
            state="accepted"
            group="B+"
            title="1 unit needed for surgery"
            facility="Dhaka Medical College Hospital · ~3 km"
            deadline="Needed by 6:00 pm today"
          />
        </Group>
        <Group title="Donor response card" className="grid gap-(--ml-space-12) md:grid-cols-2 lg:grid-cols-3">
          {DONOR_STATUSES.map((s, i) => (
            <DonorResponseCard
              key={s}
              status={s}
              donorCode={`D0${i + 1}`}
              group="B+"
              zone="approx. 2–4 km zone"
            />
          ))}
        </Group>
        <Group title="Units progress" className="grid gap-(--ml-space-16) md:grid-cols-3">
          <UnitsProgress confirmed={0} required={3} />
          <UnitsProgress confirmed={1} required={3} />
          <UnitsProgress confirmed={3} required={3} />
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 17:* Staff data */}
      <Section id="staff-data" title="Staff data">
        <Group title="KPI">
          <Kpi
            label="Today’s sales"
            value="৳18,460"
            meta="64 invoices · vs ৳16,920 last Thu"
            className="w-[220px]"
          />
          <Kpi
            tone="warning"
            label="Low stock"
            value="7 SKUs"
            meta="Below reorder level"
            className="w-[220px]"
          />
          <Kpi
            tone="critical"
            label="Expiring ≤ 30 d"
            value="3 batches"
            meta="Oldest: 12 Dec"
            className="w-[220px]"
          />
        </Group>
        <Group title="Chart legend (charts are out of scope)">
          <ChartLegendItem kind="actual" />
          <ChartLegendItem kind="forecast" />
          <ChartLegendItem kind="comparison" />
        </Group>
        <Group title="Table + pagination" className="block">
          <div className="overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff)">
            <DensityTable caption="Inventory" />
            <Pagination
              page={page}
              pageCount={18}
              onPageChange={setPage}
              summary="Showing 1–12 of 214 products"
            />
          </div>
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 17:* Feedback */}
      <Section id="feedback" title="System & feedback">
        <Group title="Alert banner" className="grid gap-(--ml-space-12) md:grid-cols-2">
          <AlertBanner tone="info" title="Demo data">
            Stock levels are simulated for this prototype.
          </AlertBanner>
          <AlertBanner
            tone="warning"
            title="Stock may be outdated"
            action={
              <Button variant="quiet" size="compact">
                Refresh
              </Button>
            }
          >
            Last synced 2 days ago.
          </AlertBanner>
          <AlertBanner tone="critical" title="Prescription required">
            A pharmacist will check your prescription at pickup.
          </AlertBanner>
          <AlertBanner tone="success" title="Donation recorded">
            Thank you. The facility will confirm after screening.
          </AlertBanner>
        </Group>
        <Group title="Toast">
          <Toast tone="success" actionLabel="View" onAction={() => undefined}>
            Order placed · 20 tablets reserved
          </Toast>
          <Toast tone="info" actionLabel="Undo" onAction={() => undefined}>
            Radius expanded to 20 km
          </Toast>
          <Toast tone="critical" actionLabel="Retry" onAction={() => undefined}>
            Couldn’t refresh stock
          </Toast>
        </Group>
        <Group title="Dialog · sheet">
          <DialogPanel
            tone="critical"
            title="Cancel this order?"
            actions={
              <>
                <Button variant="secondary" size="compact">
                  Keep order
                </Button>
                <Button variant="danger" size="compact">
                  Cancel order
                </Button>
              </>
            }
          >
            The pharmacy will release the 20 reserved tablets.
          </DialogPanel>
          <div className="shadow-ml-2 w-[390px] max-w-full rounded-t-(--ml-radius-lg) bg-(--ml-bg-base) pb-(--ml-space-24)">
            <SheetHeader title="Filters" onClose={() => undefined} />
            <p className="t-m-body px-(--ml-space-16) text-(--ml-text-secondary)">Sheet content</p>
          </div>
          <div className="flex flex-col gap-(--ml-space-8)">
            <Button variant="secondary" onClick={() => setSheetOpen(true)}>
              Open live sheet
            </Button>
          </div>
        </Group>
        <Group title="Tooltip · skeleton · empty state">
          <div className="flex flex-col items-start gap-(--ml-space-16)">
            <TooltipBubble>Available = on hand − reserved</TooltipBubble>
            <Tooltip content="Available = on hand − reserved">
              <Button variant="quiet" size="compact" icon="info">
                Hover or focus me
              </Button>
            </Tooltip>
          </div>
          <SkeletonCard className="w-full max-w-[360px]" />
          <Skeleton className="h-[16px] w-[200px]" />
          <EmptyState
            className="max-w-[360px]"
            title="No pharmacy has this in stock nearby"
            actions={<Button variant="secondary">Expand radius to 20 km</Button>}
          >
            Try a wider radius or a generic name.
          </EmptyState>
        </Group>
      </Section>

      {/* ------------------------------------------------------------ 35:2574 Global states */}
      <Section id="global-states" title="Global states">
        <Group
          title="Buttons (hover / focus are live CSS states: hover or Tab to see them)"
          className="block"
        >
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-(--ml-space-12)">
              <thead>
                <tr>
                  <th scope="col" className="sr-only">
                    State
                  </th>
                  {VARIANTS.map((v) => (
                    <th
                      key={v}
                      scope="col"
                      className="t-s-table-header text-left text-(--ml-text-secondary) uppercase"
                    >
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["Default", "Disabled", "Loading"] as const).map((state) => (
                  <tr key={state}>
                    <th
                      scope="row"
                      className="t-s-table-strong pr-(--ml-space-12) text-left text-(--ml-text-secondary)"
                    >
                      {state}
                    </th>
                    {VARIANTS.map((v) => (
                      <td key={v}>
                        <Button
                          variant={v}
                          icon="search"
                          disabled={state === "Disabled"}
                          loading={state === "Loading"}
                        >
                          {v === "danger" ? "Submit request" : "Search pharmacies"}
                        </Button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Group>
        <Group title="Fields · Quantity" className="grid gap-(--ml-space-16) sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Quantity (empty)" placeholder="e.g. 20" />
          <Field
            label="Quantity (focus)"
            placeholder="e.g. 20"

            helper="Tab here to see focus"
          />
          <Field label="Quantity (filled)" defaultValue="20" helper="20 tablets = 2 strips" />
          <Field label="Quantity (error)" defaultValue="0" error="Enter at least 1" />
          <Field label="Quantity (disabled)" defaultValue="20" disabled />
        </Group>
        <Group title="Toasts" className="flex flex-col items-start gap-(--ml-space-12)">
          <Toast tone="success" actionLabel="View" onAction={() => undefined}>
            Order placed · 20 tablets reserved
          </Toast>
          <Toast tone="info" actionLabel="Undo" onAction={() => undefined}>
            Radius expanded to 20 km
          </Toast>
          <Toast tone="critical" actionLabel="Retry" onAction={() => undefined}>
            Couldn’t refresh stock
          </Toast>
        </Group>
        <Group title="Confirmation dialog">
          <DialogPanel
            tone="warning"
            title="Confirm donation for #D01?"
            actions={
              <>
                <Button variant="secondary" size="compact">
                  Cancel
                </Button>
                <Button size="compact" icon="check">
                  Confirm donation
                </Button>
              </>
            }
          >
            Records 1 unit as collected · pending screening. It will not appear as available stock until
            approved. This cannot be undone.
          </DialogPanel>
          <Button variant="secondary" onClick={() => setConfirmOpen(true)}>
            Open live confirmation
          </Button>
        </Group>
        <Group title="Tooltip · skeleton">
          <TooltipBubble>Available = on hand − reserved</TooltipBubble>
          <SkeletonCard className="w-full max-w-[360px]" />
        </Group>
        <Group
          title="Density · comfortable (row 64) vs compact (row 40)"
          className="grid gap-(--ml-space-24) lg:grid-cols-2"
        >
          <div className="flex flex-col gap-(--ml-space-8)">
            <p className="t-s-label text-(--ml-text-secondary)">Comfortable</p>
            <DensityTable caption="Inventory, comfortable density" />
          </div>
          <div data-density="compact" className="flex flex-col gap-(--ml-space-8)">
            <p className="t-s-label text-(--ml-text-secondary)">Compact</p>
            <DensityTable caption="Inventory, compact density" />
          </div>
        </Group>
      </Section>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        tone="warning"
        title="Confirm donation for #D01?"
        confirmLabel="Confirm donation"
      >
        Records 1 unit as collected · pending screening. It will not appear as available stock until approved.
        This cannot be undone.
      </ConfirmDialog>
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters">
        <div className="flex flex-col gap-(--ml-space-12) p-(--ml-space-16)">
          <Toggle checked={toggle} onChange={setToggle} label="Open now" />
          <Button fullWidth onClick={() => setSheetOpen(false)}>
            Show results
          </Button>
        </div>
      </Sheet>
    </main>
  );
}
