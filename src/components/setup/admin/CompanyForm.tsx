"use client";
import { useState } from "react";
import { useModelAccess } from "@/components/setup/SetupGate";
import { Banner, Button, Card, Field, inputCls } from "@/components/setup/ui";
import { isEmail } from "@/lib/setup/progress";
import { errorMessage, saveCompany } from "@/lib/setup/api";
import { COMPANY_SIZES, INDUSTRIES } from "@/lib/setup/types";

/** Edit company details (PUT /api/setup/company) without re-running the wizard. */
export default function CompanyForm() {
  const { state, sync } = useModelAccess();
  const c = state.company;
  const [name, setName] = useState(c?.name ?? "");
  const [industry, setIndustry] = useState(c?.industry || INDUSTRIES[0]);
  const [size, setSize] = useState(c?.size || COMPANY_SIZES[0]);
  const [country, setCountry] = useState(c?.country || "India");
  const [contactName, setContactName] = useState(c?.contactName ?? "");
  const [contactEmail, setContactEmail] = useState(c?.contactEmail ?? "");
  const [contactPhone, setContactPhone] = useState(c?.contactPhone ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // Keep values that are not in the lists (older data) selectable
  const industries = INDUSTRIES.includes(industry) ? INDUSTRIES : [industry, ...INDUSTRIES];
  const sizes = COMPANY_SIZES.includes(size) ? COMPANY_SIZES : [size, ...COMPANY_SIZES];
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setSaved(false);
    setError("");
  };

  async function save() {
    if (busy) return;
    setSaved(false);
    if (!name.trim()) return setError("Enter your company name.");
    if (!country.trim()) return setError("Enter your country.");
    if (!contactName.trim()) return setError("Enter a contact name.");
    if (!isEmail(contactEmail)) return setError("Enter a valid contact email.");
    if (contactPhone.trim() && !/^[+\d][\d\s()-]{6,19}$/.test(contactPhone.trim())) return setError("Enter a valid phone number.");
    setError("");
    setBusy(true);
    try {
      await sync(
        await saveCompany({
          name: name.trim(),
          industry,
          size,
          country: country.trim(),
          contactName: contactName.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
        })
      );
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Company details">
      <div className="grid gap-x-6 md:grid-cols-2">
        <Field label="Company name">
          <input className={inputCls} value={name} onChange={edit(setName)} placeholder="Acme Industries" autoComplete="organization" />
        </Field>
        <Field label="Industry">
          <select className={inputCls} value={industry} onChange={edit(setIndustry)}>
            {industries.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Company size">
          <select className={inputCls} value={size} onChange={edit(setSize)}>
            {sizes.map((t) => <option key={t} value={t}>{t} employees</option>)}
          </select>
        </Field>
        <Field label="Country">
          <input className={inputCls} value={country} onChange={edit(setCountry)} placeholder="India" autoComplete="country-name" />
        </Field>
        <Field label="Contact name">
          <input className={inputCls} value={contactName} onChange={edit(setContactName)} placeholder="Aarav Sharma" autoComplete="name" />
        </Field>
        <Field label="Contact email">
          <input type="email" className={inputCls} value={contactEmail} onChange={edit(setContactEmail)} placeholder="admin@acme.com" autoComplete="email" />
        </Field>
        <Field label="Contact phone (optional)">
          <input type="tel" className={inputCls} value={contactPhone} onChange={edit(setContactPhone)} placeholder="+91 98765 43210" autoComplete="tel" />
        </Field>
      </div>

      {error && <Banner tone="err">{error}</Banner>}
      {saved && <Banner tone="ok">Company details saved.</Banner>}

      <div className="mt-4 flex justify-end border-t border-slate-800/80 pt-5">
        <Button variant="primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save company details"}</Button>
      </div>
    </Card>
  );
}