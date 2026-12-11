/**
 * placeholders.ts
 * ----------------
 * Every field of the Service Agreement template. Each one fills a {{KEY}} in the clause text
 * (clauses/core.ts, clauses/optional.ts) or decides which wording a clause uses ({{#if KEY=...}}).
 *
 * A field has:
 * - type: string | text (multi-line) | date | number | select | image
 * - required: must be filled *when the field is active* (see fieldRules.ts)
 * - label / placeholder / help: what the builder form shows
 * - options: the choices of a select field (the clause text compares against these exact strings)
 * - unit: shown after a number input ("days"); the clause text writes the unit itself
 * - defaultValue: filled in automatically (core fields on a new draft, add-on fields when the add-on is turned on)
 * - clause: the field belongs to an optional clause and is only active while that clause is on
 * - showWhen: the field is only active while another field has one of the listed values
 *
 * AI permissions live in aiPermissions.ts.
 */

export type PlaceholderType = "string" | "date" | "text" | "image" | "number" | "select";

export type PlaceholderDefinition = {
  type: PlaceholderType;
  required: boolean;
  label: string;
  placeholder: string;
  help?: string;
  options?: readonly string[];
  unit?: string;
  defaultValue?: string;
  clause?: string;
  showWhen?: { field: string; in: readonly string[] };
};

export const PARTY_TYPES = [
  "Individual",
  "Sole proprietorship",
  "Partnership",
  "Limited liability partnership",
  "Private limited company",
  "Public limited company",
  "Corporation",
  "Non-profit organisation",
] as const;

export const DISPUTE_METHODS = ["Arbitration", "Mediation, then arbitration", "Courts"] as const;
const ARBITRATION_METHODS = ["Arbitration", "Mediation, then arbitration"] as const;

export const IP_MODELS = [
  "Client owns all work product",
  "Contractor owns, client gets a licence",
  "Jointly owned",
] as const;

export const NOTICE_METHODS = ["Email", "Registered post", "Courier", "Email and registered post"] as const;

export const contractPlaceholders = {
  // -------------------------------
  // Basic Agreement Info
  // -------------------------------
  AGREEMENT_TITLE: {
    type: "string",
    required: true,
    label: "Agreement Title",
    placeholder: "e.g., Website Design Services Agreement",
  },

  EFFECTIVE_DATE: {
    type: "date",
    required: true,
    label: "Effective Date",
    placeholder: "Select effective date",
    help: "The day the agreement takes legal effect, usually the signing date.",
  },

  // -------------------------------
  // Party A Details
  // -------------------------------
  PARTY_A_NAME: {
    type: "string",
    required: true,
    label: "Party A Name",
    placeholder: "Full legal name or registered company name",
  },

  PARTY_A_TYPE: {
    type: "select",
    required: true,
    label: "Party A Type",
    placeholder: "Choose a legal form",
    options: PARTY_TYPES,
  },

  PARTY_A_ADDRESS: {
    type: "text",
    required: true,
    label: "Party A Address",
    placeholder: "Registered or principal address",
  },

  PARTY_A_EMAIL: {
    type: "string",
    required: true,
    label: "Party A Email",
    placeholder: "name@company.com",
  },

  // -------------------------------
  // Party B Details
  // -------------------------------
  PARTY_B_NAME: {
    type: "string",
    required: true,
    label: "Party B Name",
    placeholder: "Full legal name or registered company name",
  },

  PARTY_B_TYPE: {
    type: "select",
    required: true,
    label: "Party B Type",
    placeholder: "Choose a legal form",
    options: PARTY_TYPES,
  },

  PARTY_B_ADDRESS: {
    type: "text",
    required: true,
    label: "Party B Address",
    placeholder: "Registered or principal address",
  },

  PARTY_B_EMAIL: {
    type: "string",
    required: true,
    label: "Party B Email",
    placeholder: "name@company.com",
  },

  // -------------------------------
  // Scope / Services
  // -------------------------------
  SERVICE_DESCRIPTION: {
    type: "text",
    required: true,
    label: "Service Description",
    placeholder: "Describe the services Party B will provide",
  },

  DELIVERABLES: {
    type: "text",
    required: true,
    label: "Deliverables",
    placeholder: "List what Party B will hand over",
  },

  SERVICE_LOCATION: {
    type: "string",
    required: true,
    label: "Service Location",
    placeholder: "e.g., Remote / On-site at Party A's office, Kochi",
  },

  // -------------------------------
  // Time / Term
  // -------------------------------
  START_DATE: {
    type: "date",
    required: true,
    label: "Start Date",
    placeholder: "Select contract start date",
  },

  END_DATE: {
    type: "date",
    required: true,
    label: "End Date",
    placeholder: "Select contract end date",
  },

  CONTRACT_TERM_DESCRIPTION: {
    type: "text",
    required: false,
    label: "Renewal or extension terms",
    placeholder: "e.g., The term may be extended by mutual written agreement for further 3-month periods.",
  },

  // -------------------------------
  // Payment
  // -------------------------------
  PAYMENT_AMOUNT: {
    type: "string",
    required: true,
    label: "Payment Amount",
    placeholder: "e.g., 5000",
  },

  PAYMENT_CURRENCY: {
    type: "string",
    required: true,
    label: "Payment Currency",
    placeholder: "e.g., USD / INR",
  },

  PAYMENT_SCHEDULE: {
    type: "string",
    required: true,
    label: "Payment Schedule",
    placeholder: "e.g., Monthly / Milestone-based",
  },

  PAYMENT_METHOD: {
    type: "string",
    required: true,
    label: "Payment Method",
    placeholder: "e.g., Bank transfer / UPI",
  },

  INVOICE_DUE_DAYS: {
    type: "number",
    required: true,
    label: "Invoices due within",
    placeholder: "15",
    unit: "days",
    defaultValue: "15",
  },

  LATE_PAYMENT_INTEREST: {
    type: "string",
    required: false,
    label: "Late Payment Interest",
    placeholder: "e.g., 1.5% per month",
    help: "Leave empty to charge no interest on late payments.",
  },

  TAXES_DESCRIPTION: {
    type: "text",
    required: false,
    label: "Taxes",
    placeholder: "e.g., Amounts are exclusive of GST, which Party A pays in addition.",
    help: "Leave empty and each party pays its own taxes.",
  },

  EXPENSES_POLICY: {
    type: "select",
    required: true,
    label: "Expenses",
    placeholder: "Choose who pays expenses",
    options: ["Included in the fee", "Reimbursed with prior written approval"],
    defaultValue: "Included in the fee",
  },

  // -------------------------------
  // Confidentiality
  // -------------------------------
  CONFIDENTIALITY_TERM: {
    type: "string",
    required: true,
    label: "Confidentiality Term",
    placeholder: "e.g., 2 years",
    help: "How long secrets stay protected after the agreement ends.",
    defaultValue: "2 years",
  },

  // -------------------------------
  // Intellectual Property
  // -------------------------------
  IP_OWNERSHIP_MODEL: {
    type: "select",
    required: true,
    label: "Who owns the work",
    placeholder: "Choose an ownership model",
    options: IP_MODELS,
    defaultValue: "Client owns all work product",
  },

  // -------------------------------
  // Liability
  // -------------------------------
  LIABILITY_CAP: {
    type: "string",
    required: true,
    label: "Liability Cap",
    placeholder: "e.g., the total fees paid under this Agreement",
    defaultValue: "the total fees paid or payable under this Agreement",
  },

  // -------------------------------
  // Termination
  // -------------------------------
  TERMINATION_NOTICE_DAYS: {
    type: "number",
    required: true,
    label: "Notice to end early",
    placeholder: "30",
    unit: "days",
    help: "Either side can end the agreement without reason by giving this much notice.",
    defaultValue: "30",
  },

  CURE_PERIOD_DAYS: {
    type: "number",
    required: true,
    label: "Time to fix a breach",
    placeholder: "15",
    unit: "days",
    help: "How long a side has to fix a breach before the other can end the agreement.",
    defaultValue: "15",
  },

  // -------------------------------
  // Governing Law & Jurisdiction
  // -------------------------------
  GOVERNING_LAW_STATE: {
    type: "string",
    required: true,
    label: "Governing Law State",
    placeholder: "e.g., Kerala",
  },

  GOVERNING_LAW_COUNTRY: {
    type: "string",
    required: true,
    label: "Governing Law Country",
    placeholder: "e.g., India",
  },

  // -------------------------------
  // Dispute Resolution
  // -------------------------------
  DISPUTE_RESOLUTION_METHOD: {
    type: "select",
    required: true,
    label: "Dispute Resolution Method",
    placeholder: "Choose how disputes are settled",
    options: DISPUTE_METHODS,
    defaultValue: "Arbitration",
  },

  ARBITRATION_LOCATION: {
    type: "string",
    required: true,
    label: "Seat of arbitration",
    placeholder: "e.g., Kochi, India",
    showWhen: { field: "DISPUTE_RESOLUTION_METHOD", in: ARBITRATION_METHODS },
  },

  // -------------------------------
  // Notices
  // -------------------------------
  NOTICE_METHOD: {
    type: "select",
    required: true,
    label: "Notice Method",
    placeholder: "Choose how notices are sent",
    options: NOTICE_METHODS,
    defaultValue: "Email",
  },

  NOTICE_ADDRESS_PARTY_A: {
    type: "text",
    required: true,
    label: "Notice Address (Party A)",
    placeholder: "Where notices to Party A are sent",
  },

  NOTICE_ADDRESS_PARTY_B: {
    type: "text",
    required: true,
    label: "Notice Address (Party B)",
    placeholder: "Where notices to Party B are sent",
  },

  // -------------------------------
  // Signature Fields
  // -------------------------------
  PARTY_A_SIGNATORY_NAME: {
    type: "string",
    required: true,
    label: "Party A Signatory Name",
    placeholder: "Person signing for Party A",
  },

  PARTY_A_SIGNATORY_TITLE: {
    type: "string",
    required: true,
    label: "Party A Signatory Title",
    placeholder: "e.g., Director / Proprietor",
  },

  PARTY_B_SIGNATORY_NAME: {
    type: "string",
    required: true,
    label: "Party B Signatory Name",
    placeholder: "Person signing for Party B",
  },

  PARTY_B_SIGNATORY_TITLE: {
    type: "string",
    required: true,
    label: "Party B Signatory Title",
    placeholder: "e.g., Director / Proprietor",
  },

  // -------------------------------
  // Add-on: Acceptance & warranty
  // -------------------------------
  ACCEPTANCE_PERIOD_DAYS: {
    type: "number",
    required: true,
    label: "Review period",
    placeholder: "7",
    unit: "days",
    help: "Time Party A has to accept a deliverable or list what's wrong with it.",
    defaultValue: "7",
    clause: "acceptance",
  },
  REVISION_ROUNDS: {
    type: "number",
    required: true,
    label: "Included revision rounds",
    placeholder: "2",
    unit: "rounds",
    defaultValue: "2",
    clause: "acceptance",
  },
  WARRANTY_PERIOD_DAYS: {
    type: "number",
    required: true,
    label: "Defect-fix warranty",
    placeholder: "30",
    unit: "days",
    help: "Party B fixes defects free of charge for this long after acceptance.",
    defaultValue: "30",
    clause: "acceptance",
  },

  // -------------------------------
  // Add-on: Indemnification
  // -------------------------------
  INDEMNITY_TYPE: {
    type: "select",
    required: true,
    label: "Who indemnifies",
    placeholder: "Choose who is covered",
    options: ["Mutual", "Party B indemnifies Party A", "Party A indemnifies Party B"],
    defaultValue: "Mutual",
    clause: "indemnification",
  },
  INDEMNITY_NOTICE_DAYS: {
    type: "number",
    required: true,
    label: "Notice of a claim within",
    placeholder: "10",
    unit: "days",
    defaultValue: "10",
    clause: "indemnification",
  },

  // -------------------------------
  // Add-on: Non-solicitation
  // -------------------------------
  NON_SOLICIT_MONTHS: {
    type: "number",
    required: true,
    label: "Lasts after the agreement ends",
    placeholder: "12",
    unit: "months",
    defaultValue: "12",
    clause: "non_solicitation",
  },
  NON_SOLICIT_SCOPE: {
    type: "select",
    required: true,
    label: "Covers",
    placeholder: "Choose who is protected",
    options: ["Employees and contractors", "Employees, contractors and clients"],
    defaultValue: "Employees and contractors",
    clause: "non_solicitation",
  },

  // -------------------------------
  // Add-on: Data protection
  // -------------------------------
  DATA_PROTECTION_LAW: {
    type: "string",
    required: true,
    label: "Data protection law",
    placeholder: "e.g., Digital Personal Data Protection Act, 2023 / GDPR",
    defaultValue: "all applicable data protection laws",
    clause: "data_protection",
  },
  DATA_BREACH_NOTICE_HOURS: {
    type: "number",
    required: true,
    label: "Report a data breach within",
    placeholder: "72",
    unit: "hours",
    defaultValue: "72",
    clause: "data_protection",
  },
  DPA_REQUIRED: {
    type: "select",
    required: true,
    label: "Separate data processing agreement",
    placeholder: "Choose",
    options: ["Yes", "No"],
    defaultValue: "No",
    clause: "data_protection",
  },

  // -------------------------------
  // Add-on: Force majeure
  // -------------------------------
  FORCE_MAJEURE_NOTICE_DAYS: {
    type: "number",
    required: true,
    label: "Notify the other side within",
    placeholder: "5",
    unit: "days",
    defaultValue: "5",
    clause: "force_majeure",
  },
  FORCE_MAJEURE_TERMINATION_DAYS: {
    type: "number",
    required: true,
    label: "Either side may end it after",
    placeholder: "30",
    unit: "days",
    help: "If the event keeps going this long, either side may end the agreement.",
    defaultValue: "30",
    clause: "force_majeure",
  },

  // -------------------------------
  // Add-on: Assignment
  // -------------------------------
  ASSIGNMENT_POLICY: {
    type: "select",
    required: true,
    label: "Transfer of the agreement",
    placeholder: "Choose a policy",
    options: ["Prior written consent required", "Free transfer to affiliates and successors", "No transfer allowed"],
    defaultValue: "Prior written consent required",
    clause: "assignment",
  },

  // -------------------------------
  // System fields
  // -------------------------------
  PARTY_A_SIGNATURE: {
    type: "string",
    required: false,
    label: "Party A Digital Signature",
    placeholder: "Automatic upon agreement",
  },
  PARTY_B_SIGNATURE: {
    type: "string",
    required: false,
    label: "Party B Digital Signature",
    placeholder: "Automatic upon agreement",
  },
  COMPANY_LOGO: {
    type: "image",
    required: false,
    label: "Company Logo",
    placeholder: "Upload your company logo",
  },
  BACKGROUND_IMAGE: {
    type: "image",
    required: false,
    label: "Background Image",
    placeholder: "Upload a background image for the contract",
  },
} as const satisfies Record<string, PlaceholderDefinition>;

/** Union of every field key: "PARTY_A_NAME" | "PAYMENT_AMOUNT" | ... */
export type PlaceholderKey = keyof typeof contractPlaceholders;

/** Field values by key, as stored in the builder and sent to the API. */
export type PlaceholderValueMap = Record<PlaceholderKey, string>;

/** The definition of a field, or undefined for an unknown key. */
export function placeholderDef(key: string): PlaceholderDefinition | undefined {
  return (contractPlaceholders as Record<string, PlaceholderDefinition>)[key];
}
