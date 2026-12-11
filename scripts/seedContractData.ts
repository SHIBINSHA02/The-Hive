// scripts/seedContractData.ts
// Builds seed contract data exactly the way the app's "Create contract" flow does
// (app/(protected)/dashboard/mycontracts/create-contract → POST /api/contract/save):
// the wizard's form fields → the service-agreement template generator → contract text,
// key points, clauses and the payment ledger parsed from the payment schedule table.
// Test data only: names come from the users, addresses are fictional.
import { getContractLogic } from "../lib/contract-templates/logic-registry";

const DAY = 24 * 60 * 60 * 1000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export interface SeedParty {
  name: string;
  email: string;
}

export interface SeedContractInput {
  owner: SeedParty; // Party A: the client who creates and sends the contract
  receiver: SeedParty; // Party B: the contractor who receives it
  start: Date;
  end: Date;
}

/** The optional clauses ticked in the wizard's clause step. */
export const SEED_CLAUSES = ["confidentiality", "intellectual_property", "limitation_of_liability", "force_majeure", "severability", "amendments"];

export function buildServiceAgreement({ owner, receiver, start, end }: SeedContractInput) {
  const total = 2400;
  const currency = "USD";
  // 30% on signing, 40% halfway, 30% on delivery.
  const mid = new Date(start.getTime() + Math.round((end.getTime() - start.getTime()) / 2 / DAY) * DAY);
  const schedule: [Date, number][] = [
    [start, total * 0.3],
    [mid, total * 0.4],
    [end, total * 0.3],
  ];

  const formData: Record<string, string> = {
    AGREEMENT_TITLE: "Website Redesign Services Agreement",
    EFFECTIVE_DATE: ymd(start),

    PARTY_A_NAME: owner.name,
    PARTY_A_TYPE: "Company",
    PARTY_A_ADDRESS: "12 Market Road, Kochi, Kerala 682011, India",
    PARTY_A_EMAIL: owner.email,

    PARTY_B_NAME: receiver.name,
    PARTY_B_TYPE: "Freelancer",
    PARTY_B_ADDRESS: "45 Beach Lane, Thiruvananthapuram, Kerala 695007, India",
    PARTY_B_EMAIL: receiver.email,

    SERVICE_DESCRIPTION:
      "Redesign of Party A's marketing website: research, wireframes, visual design and responsive page templates, delivered as design files and a component guide ready for development",
    DELIVERABLES:
      "a sitemap and wireframes for up to 8 page templates; desktop and mobile designs for each template; a component and style guide; and the source design files with exported assets",
    SERVICE_LOCATION: "Remote",
    START_DATE: ymd(start),
    END_DATE: ymd(end),
    CONTRACT_TERM_DESCRIPTION: "Two rounds of revisions are included for each deliverable.",

    PAYMENT_AMOUNT: String(total),
    PAYMENT_CURRENCY: currency,
    // Same markdown table the wizard's payment step produces (the save route parses it into milestones).
    PAYMENT_SCHEDULE: [
      "| Date | Amount |",
      "| --- | --- |",
      ...schedule.map(([d, amt]) => `| ${ymd(d)} | ${amt.toFixed(2)} ${currency} |`),
    ].join("\n"),
    PAYMENT_METHOD: "Bank Transfer",
    LATE_PAYMENT_INTEREST: "1.5% per month",
    TAXES_DESCRIPTION: "Each party pays its own taxes. Amounts exclude GST, which is added where applicable.",

    CONFIDENTIALITY_TERM: "2 years",
    IP_OWNERSHIP_MODEL: "Client owns all final deliverables once paid in full; Contractor may show the work in their portfolio",
    LIABILITY_CAP: "Total contract value",
    GOVERNING_LAW_STATE: "Kerala",
    GOVERNING_LAW_COUNTRY: "India",
    DISPUTE_RESOLUTION_METHOD: "Arbitration",
    ARBITRATION_LOCATION: "Kochi, Kerala",

    NOTICE_METHOD: "Email",
    NOTICE_ADDRESS_PARTY_A: owner.email,
    NOTICE_ADDRESS_PARTY_B: receiver.email,

    PARTY_A_SIGNATORY_NAME: owner.name,
    PARTY_A_SIGNATORY_TITLE: "Director",
    PARTY_B_SIGNATORY_NAME: receiver.name,
    PARTY_B_SIGNATORY_TITLE: "Freelance Designer",
  };

  const logic = getContractLogic("service-agreement");
  const validation = logic.validate(formData);
  if (!validation.isValid) {
    throw new Error(`Seed form data is incomplete: ${[...validation.missingRequired, ...validation.datatypeErrors.map((e: { key: string }) => e.key)].join(", ")}`);
  }
  const content = logic.generate({ placeholderValues: formData, selectedOptionalClauses: SEED_CLAUSES, isDraft: true });

  // Same fields POST /api/contract/save stores.
  const contract = {
    contractTitle: formData.AGREEMENT_TITLE,
    description: formData.SERVICE_DESCRIPTION.slice(0, 150) + "...",
    summary: `Agreement between ${formData.PARTY_A_NAME} and ${formData.PARTY_B_NAME}`,
    companyName: formData.PARTY_B_NAME,
    contractType: "service-agreement",
    contractContent: content,
    startDate: start,
    deadline: end,
    clauses: SEED_CLAUSES,
    keypoints: [
      `Service Location: ${formData.SERVICE_LOCATION}`,
      `Payment: ${formData.PAYMENT_AMOUNT} ${formData.PAYMENT_CURRENCY}`,
      `Notice Method: ${formData.NOTICE_METHOD}`,
    ],
  };

  const finance = {
    totalAmount: total,
    paidAmount: 0,
    dueAmount: total,
    currency,
    paymentStatus: "not_started" as const,
    milestones: schedule.map(([d, amt]) => ({ title: `Installment due ${ymd(d)}`, amount: amt, dueDate: d, isPaid: false })),
  };

  return { formData, contract, finance };
}
