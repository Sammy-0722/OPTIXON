"use client";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useSetup } from "../SetupProvider";
import { Banner } from "../ui";
import InfoPanel from "../InfoPanel";
import { SESSION_STORAGE_KEY } from "@/lib/auth";
import { isEmail } from "@/lib/setup/progress";
import { errorMessage, saveCompany } from "@/lib/setup/api";
import { labelCls, controlCls, primaryBtn, footerBar } from "../stepStyles";

const INDUSTRIES = ["Manufacturing", "Retail", "Healthcare", "Education", "IT & Software", "Logistics & Transport", "Hospitality", "Banking & Finance", "Government", "Other"];
const SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];
const COUNTRIES = ["India", "United Arab Emirates", "Singapore", "United Kingdom", "United States", "Australia", "Other"];

const cardCls =
  "w-full rounded-2xl border border-[#1e2a45] bg-[#0d1528] p-4 shadow-lg shadow-black/30 lg:p-5";

/** Keeps a saved value selectable even if it is not in the default list. */
const withCurrent = (list: string[], v: string) => (v && !list.includes(v) ? [v, ...list] : list);

/** The saved session does not change while this step is open, so there is nothing to subscribe to. */
const subscribeSession = () => () => {};

/** Raw session string from storage. A string snapshot stays stable between renders. */
function readSession(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** localStorage does not exist during server rendering. */
const readServerSession = (): string | null => null;

/** Name and email of the signed-in user, or empty strings if missing or malformed. */
function parseContact(raw: string | null): { name: string; email: string } {
  const empty = { name: "", email: "" };
  if (!raw) return empty;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return empty;
    return {
      name: "name" in data && typeof data.name === "string" ? data.name.trim() : "",
      email: "email" in data && typeof data.email === "string" ? data.email.trim() : "",
    };
  } catch {
    return empty;
  }
}

export default function CompanyStep() {
  const { setup, sync } = useSetup();
  const router = useRouter();
  const c = setup.company;
  const sessionRaw = useSyncExternalStore(subscribeSession, readSession, readServerSession);
  const signedIn = parseContact(sessionRaw);

  const [name, setName] = useState(c?.name ?? "");
  const [industry, setIndustry] = useState(c?.industry || INDUSTRIES[0]);
  const [size, setSize] = useState(c?.size || SIZES[0]);
  const [country, setCountry] = useState(c?.country || "India");
  // null means "nothing saved or typed yet", so the signed-in user's value is shown.
  // Once the user types (even clearing the field), their input wins.
  const [contactNameInput, setContactName] = useState<string | null>(c?.contactName || null);
  const [contactEmailInput, setContactEmail] = useState<string | null>(c?.contactEmail || null);
  const [contactPhone, setContactPhone] = useState(c?.contactPhone ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const contactName = contactNameInput ?? signedIn.name;
  const contactEmail = contactEmailInput ?? signedIn.email;

  async function submit() {
    const cleanName = name.trim();
    const cleanContactName = contactName.trim();
    const cleanContactEmail = contactEmail.trim();
    const cleanPhone = contactPhone.trim();

    if (!cleanName) return setError("Enter your company name.");
    if (!cleanContactName) return setError("Enter the contact person's name.");
    if (!isEmail(cleanContactEmail)) return setError("Enter a valid contact email.");
    if (cleanPhone && !/^[+\d][\d\s()-]{6,}$/.test(cleanPhone)) return setError("Enter a valid phone number.");
    setError("");
    setBusy(true);
    try {
      const next = await saveCompany({
        name: cleanName, industry, size, country,
        contactName: cleanContactName, contactEmail: cleanContactEmail, contactPhone: cleanPhone,
      });
      await sync(next);
      router.push("/setup/purchase");
    } catch (e) {
      setError(errorMessage(e, "Could not save company details."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={cardCls}>
        <div className="space-y-3">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="company-name" className={labelCls}>Company name</label>
              <input id="company-name" className={controlCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Industries" autoComplete="organization" />
            </div>
            <div>
              <label htmlFor="industry" className={labelCls}>Industry</label>
              <select id="industry" className={controlCls} value={industry} onChange={(e) => setIndustry(e.target.value)}>
                {withCurrent(INDUSTRIES, industry).map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="size" className={labelCls}>Company size</label>
              <select id="size" className={controlCls} value={size} onChange={(e) => setSize(e.target.value)}>
                {withCurrent(SIZES, size).map((t) => <option key={t} value={t}>{t} employees</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="country" className={labelCls}>Country</label>
              <select id="country" className={controlCls} value={country} onChange={(e) => setCountry(e.target.value)}>
                {withCurrent(COUNTRIES, country).map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="contact-name" className={labelCls}>Contact name</label>
              <input id="contact-name" className={controlCls} value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Aarav Sharma" autoComplete="name" />
            </div>
            <div>
              <label htmlFor="contact-email" className={labelCls}>Contact email</label>
              <input id="contact-email" type="email" className={controlCls} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="admin@acme.com" autoComplete="email" />
            </div>
            <div>
              <label htmlFor="contact-phone" className={labelCls}>Contact phone (optional)</label>
              <input id="contact-phone" type="tel" className={controlCls} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98765 43210" autoComplete="tel" />
            </div>
          </div>

          {error && <Banner tone="err">{error}</Banner>}

          <div className={footerBar}>
            <button type="button" onClick={submit} disabled={busy} className={primaryBtn}>
              {busy ? "Saving…" : "Save and continue"}
            </button>
          </div>
        </div>
      </section>

      <InfoPanel
        title="About these settings"
        items={[
          <><strong className="font-medium text-white">Company name</strong> is shown in the dashboard header and in your reports.</>,
          <><strong className="font-medium text-white">Industry</strong> and <strong className="font-medium text-white">company size</strong> help us tailor defaults for your account.</>,
          <><strong className="font-medium text-white">Contact name, email and phone</strong> identify the account owner. The contact email is also the default recipient on the Alerts step.</>,
          <>Your details are saved to your account when you choose Save and continue.</>,
        ]}
      />
    </div>
  );
}