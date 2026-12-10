"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import type { ContractTypeDef, FieldDef } from "@/lib/contracts";
import { isFieldVisible } from "@/lib/contracts";
import { DOC_LANG_FIELD } from "@/lib/doc-lang";

type Values = Record<string, string>;

function inputType(field: FieldDef): string {
  switch (field.type) {
    case "money":
    case "number":
      return "number";
    case "date":
      return "date";
    case "email":
      return "email";
    case "tel":
      return "tel";
    default:
      return "text";
  }
}

function FieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: FieldDef;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = `f_${field.name}`;
  return (
    <div className={`field${field.colSpan === 2 ? " field-span-2" : ""}`}>
      <label className="label" htmlFor={id}>
        {field.label}
        {field.required ? <span style={{ color: "var(--orange)" }}> *</span> : null}
      </label>
      {field.type === "textarea" ? (
        <textarea
          id={id}
          className="textarea"
          value={value}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.type === "select" ? (
        <select id={id} className="select" value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Selecciona…</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
          <input
            id={id}
            className="input"
            type={inputType(field)}
            value={value}
            placeholder={field.placeholder}
            step={field.type === "money" ? "0.01" : field.type === "number" ? "any" : undefined}
            inputMode={field.type === "money" || field.type === "number" ? "decimal" : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.suffix ? <span className="small muted nowrap">{field.suffix}</span> : null}
        </div>
      )}
      {field.help ? <p className="hint">{field.help}</p> : null}
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}

export function ContractWizard({
  typeDef,
  initialValues,
  mode = "new",
  contractId,
  canSign,
}: {
  typeDef: ContractTypeDef;
  initialValues?: Values;
  mode?: "new" | "edit";
  contractId?: string;
  canSign: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => {
    const initial = { [DOC_LANG_FIELD]: "Castellano", ...(initialValues ?? {}) };
    if (!initial[DOC_LANG_FIELD]?.trim()) initial[DOC_LANG_FIELD] = "Castellano";
    return initial;
  });
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const sections = typeDef.sections;
  const totalSteps = sections.length + 1;
  const isReview = step === sections.length;
  const currentSection = sections[step];

  const progress = useMemo(() => Math.round(((step + 1) / totalSteps) * 100), [step, totalSteps]);

  function update(name: string, value: string) {
    setValues((previous) => ({ ...previous, [name]: value }));
    setSaved(null);
    if (errors[name]) {
      setErrors((previous) => {
        const next = { ...previous };
        delete next[name];
        return next;
      });
    }
  }

  function validateSection(index: number): boolean {
    const section = sections[index];
    const nextErrors: Record<string, string> = {};
    for (const field of section.fields) {
      if (!isFieldVisible(field, values)) continue;
      const value = (values[field.name] ?? "").trim();
      if (field.required && !value) nextErrors[field.name] = "Este campo es obligatorio.";
      else if (value && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value))
        nextErrors[field.name] = "Email no válido.";
      else if (value && field.type === "nif" && !/^[0-9A-Za-z][0-9A-Za-z-]{5,19}$/.test(value))
        nextErrors[field.name] = "NIF/NIE/CIF no válido.";
      else if (value && field.type === "iban" && !/^[A-Za-z]{2}[0-9A-Za-z]{13,32}$/.test(value.replace(/\s+/g, "")))
        nextErrors[field.name] = "IBAN no válido.";
      else if (value && (field.type === "money" || field.type === "number") && Number.isNaN(Number(value.replace(",", "."))))
        nextErrors[field.name] = "Importe no válido.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function goNext() {
    if (!validateSection(step)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setStep((previous) => Math.min(totalSteps - 1, previous + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setStep((previous) => Math.max(0, previous - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function persist(redirectAfter: boolean) {
    setSaving(true);
    setServerError(null);
    try {
      const url = mode === "new" ? "/api/contratos" : `/api/contratos/${contractId}`;
      const response = await fetch(url, {
        method: mode === "new" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: typeDef.id, data: values }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
        errors?: Record<string, string>;
      };
      if (!response.ok) {
        if (payload.errors) setErrors(payload.errors);
        setServerError(payload.error ?? "No se pudo guardar el contrato. Revisa los campos marcados.");
        return;
      }
      if (redirectAfter && payload.id) {
        router.push(`/app/contratos/${payload.id}`);
        router.refresh();
        return;
      }
      setSaved("Borrador guardado correctamente.");
      if (payload.id && mode === "new") {
        router.push(`/app/contratos/${payload.id}/editar`);
        router.refresh();
      }
    } catch {
      setServerError("Error de red al guardar el contrato. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  const endDate = values.fecha_fin || values.fecha_limite;
  const keySummary: Array<[string, string]> = [
    ["Renta / precio", values.renta_mensual || values.precio_total || values.precio_salida || "—"],
    ["Inmueble", values.inmueble_direccion || "—"],
    ["Municipio", values.inmueble_municipio || "—"],
    ["Inicio", values.fecha_inicio || "—"],
    [
      "Fin / plazo",
      endDate || (values.duracion_meses ? `${values.duracion_meses} meses` : "—"),
    ],
  ];

  return (
    <div className="wizard-grid">
      <div>
        <div className="stepper">
          {sections.map((section, index) => (
            <button
              key={section.id}
              type="button"
              className={`step${index === step ? " current" : index < step ? " done" : ""}`}
              onClick={() => setStep(index)}
            >
              <span className="n">{index < step ? "✓" : index + 1}</span>
              {section.title.split(" ")[0]}
            </button>
          ))}
          <span className={`step${isReview ? " current" : ""}`}>
            <span className="n">{isReview ? totalSteps : "✓"}</span>
            Revisar
          </span>
        </div>

        <div style={{ height: 5, background: "#eee6d8", borderRadius: 999, marginBottom: 18, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${progress}%`, background: "var(--teal)", transition: "width .2s ease" }} />
        </div>

        {serverError ? (
          <div className="notice notice-danger" style={{ marginBottom: 14 }} role="alert">
            {serverError}
          </div>
        ) : null}
        {saved ? <div className="notice notice-ok" style={{ marginBottom: 14 }}>{saved}</div> : null}

        <div className="card">
          {!isReview && currentSection ? (
            <>
              <p className="eyebrow">Paso {step + 1} de {totalSteps}</p>
              <h3 style={{ fontSize: "1.25rem", margin: "4px 0 6px" }}>{currentSection.title}</h3>
              <p className="small muted" style={{ marginBottom: 18 }}>{currentSection.description}</p>
              <div className="form-grid">
                {currentSection.fields
                  .filter((field) => isFieldVisible(field, values) || Boolean(values[field.name]))
                  .map((field) =>
                    field.type === "checkbox" ? (
                      <div key={field.name} className="field field-span-2">
                        <p className="hint">{field.help}</p>
                      </div>
                    ) : (
                      <FieldInput
                        key={field.name}
                        field={field}
                        value={values[field.name] ?? ""}
                        error={errors[field.name]}
                        onChange={(value) => update(field.name, value)}
                      />
                    ),
                  )}
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">Revisión final</p>
              <h3 style={{ fontSize: "1.25rem", margin: "4px 0 6px" }}>Revisa los datos antes de generar el contrato</h3>
              <p className="small muted" style={{ marginBottom: 16 }}>
                Al crear el contrato se genera el documento con tus datos y tu marca. Podrás corregirlo
                mientras siga en borrador; una vez firmado será inmutable.
              </p>
              <div className="stack">
                {sections.map((section, index) => (
                  <div key={section.id} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14 }}>
                    <div className="row-between" style={{ marginBottom: 8 }}>
                      <strong className="small">{section.title}</strong>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => setStep(index)}>
                        Editar
                      </button>
                    </div>
                    <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "6px 18px", margin: 0 }}>
                      {section.fields
                        .filter((field) => isFieldVisible(field, values) && (values[field.name] ?? "").trim())
                        .map((field) => (
                          <div key={field.name}>
                            <dt className="tiny muted">{field.label}</dt>
                            <dd className="small" style={{ margin: 0 }}>{values[field.name]}</dd>
                          </div>
                        ))}
                    </dl>
                  </div>
                ))}
              </div>
              {!canSign ? (
                <div className="notice notice-warn" style={{ marginTop: 16 }}>
                  Tu plan no incluye firma electrónica: podrás generar y descargar el documento para firma
                  manual. La firma electrónica está disponible en Premium y Agencia.
                </div>
              ) : null}
            </>
          )}

          <div className="row-between" style={{ marginTop: 22 }}>
            <div className="row" style={{ gap: 8 }}>
              {step > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={goBack}>
                  Atrás
                </button>
              ) : (
                <Link href="/app/contratos/nuevo" className="btn btn-ghost">Cambiar modelo</Link>
              )}
              {!isReview ? (
                <button type="button" className="btn btn-ghost" onClick={() => persist(false)} disabled={saving}>
                  Guardar borrador
                </button>
              ) : null}
            </div>
            {!isReview ? (
              <button type="button" className="btn btn-accent" onClick={goNext}>
                Continuar
              </button>
            ) : (
              <button type="button" className="btn btn-accent" onClick={() => persist(true)} disabled={saving}>
                {saving ? "Generando…" : mode === "new" ? "Crear contrato" : "Guardar cambios"}
              </button>
            )}
          </div>
        </div>
      </div>

      <aside className="stack" style={{ position: "sticky", top: 86 }}>
        <div className="card">
          <span className="badge badge-teal">{typeDef.badge}</span>
          <h3 style={{ fontSize: "1.05rem", margin: "8px 0 4px" }}>{typeDef.label}</h3>
          <p className="tiny muted">{typeDef.description}</p>
          <hr className="divider" />
          <p className="label" style={{ marginBottom: 6 }}>Resumen</p>
          <div className="stack-sm">
            {keySummary.map(([label, value]) => (
              <div key={label} className="row-between">
                <span className="tiny muted">{label}</span>
                <span className="small strong" style={{ maxWidth: 170, textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card card-flat">
          <p className="label" style={{ marginBottom: 6 }}>Base legal citada</p>
          <ul className="tiny muted" style={{ paddingLeft: 16, margin: 0 }}>
            {typeDef.legalBasis.map((item) => (
              <li key={item} style={{ marginBottom: 4 }}>{item}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
