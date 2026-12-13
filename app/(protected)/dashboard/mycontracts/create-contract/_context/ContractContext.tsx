"use client";

import { createContext, useContext, useState, ReactNode, useCallback, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { meQuery } from "@/lib/queries";
import type { UserProfile } from "@/types/dashboard";
import { 
  getContractTemplate, 
  type ContractType,
  type ContractTemplateModule
} from "@/lib/contract-templates/registry";

// ============================================
// TYPE DEFINITIONS
// ============================================

type PlaceholderValueMap = Record<string, string>;

type CreatorRole = 'client' | 'contractor' | null;

/** Fills in the creator's own side from their profile, keeping any name already typed. The other party is always entered by hand. */
function fillOwnSide(values: Partial<PlaceholderValueMap>, role: CreatorRole, profile: UserProfile | null): Partial<PlaceholderValueMap> {
  const own = role === 'contractor' ? profile?.contractorProfile : role === 'client' ? profile?.clientProfile : null;
  if (!own) return values;
  const side = role === 'contractor' ? 'PARTY_B' : 'PARTY_A';
  return {
    ...values,
    [`${side}_NAME`]: values[`${side}_NAME`] || own.name || "",
    [`${side}_EMAIL`]: profile?.user.email || values[`${side}_EMAIL`],
    [`${side}_SIGNATORY_NAME`]: values[`${side}_SIGNATORY_NAME`] || own.name || "",
  };
}

/** Exchanges everything entered for Party A and Party B, so each person's details follow them when you change sides. */
function swapSides(values: Partial<PlaceholderValueMap>): Partial<PlaceholderValueMap> {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key.replace(/PARTY_([AB])(?=_|$)/, (_, s) => `PARTY_${s === "A" ? "B" : "A"}`), value])
  );
}

type ContractContextType = {
  contractType: ContractType;
  template: ContractTemplateModule;
  formData: Partial<PlaceholderValueMap>;
  updateField: (key: string, value: string) => void;
  updateFields: (fields: Partial<PlaceholderValueMap>) => void;
  selectedClauses: string[];
  /** Turns an add-on clause on or off; turning it on fills its empty fields with their defaults. */
  toggleClause: (clauseId: string) => void;
  resetForm: () => void;
  isInitialized: boolean; 
  userProfile: UserProfile | null;
  creatorRole: CreatorRole;
  /** Which side you are; also fills that side's details from your profile. */
  setCreatorRole: (role: CreatorRole) => void;
};

// ============================================
// CONTEXT CREATION
// ============================================

const ContractContext = createContext<ContractContextType | null>(null);

// ============================================
// PROVIDER COMPONENT
// ============================================

type ContractProviderProps = {
  children: ReactNode;
  contractType: ContractType;
};

export function ContractProvider({ 
  children, 
  contractType 
}: ContractProviderProps) {
  
  const template = useMemo(() => {
    try {
      return getContractTemplate(contractType);
    } catch (error) {
      console.error(`Failed to load template: ${contractType}`, error);
      throw error;
    }
  }, [contractType]);
  
  const [formData, setFormData] = useState<Partial<PlaceholderValueMap>>({});
  const [selectedClauses, setSelectedClauses] = useState<string[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [creatorRole, setRole] = useState<CreatorRole>(null);

  const queryClient = useQueryClient();

  // --- PERSISTENCE LOGIC START ---

  // 1. Load data from LocalStorage on mount
  useEffect(() => {
    async function loadData() {
      const storageKey = `contract_draft_${contractType}`;
      const savedData = localStorage.getItem(storageKey);
      const savedClauses = localStorage.getItem(`${storageKey}_clauses`);

      let initialFormData: Partial<PlaceholderValueMap> = {};
      let profile: UserProfile | null = null;
      let role: CreatorRole = null;

      if (savedData) {
        try {
          initialFormData = JSON.parse(savedData);
        } catch (e) {
          console.error("Failed to restore form data", e);
        }
      }

      if (savedClauses) {
        try {
          // Keep only clauses that are still add-ons (confidentiality, IP, etc. are now always included).
          const ids: unknown = JSON.parse(savedClauses);
          setSelectedClauses(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string" && id in template.optionalClauses) : []);
        } catch (e) {
          console.error("Failed to restore clauses", e);
        }
      }

      // Fetch user profile for auto-fill
      try {
        profile = await queryClient.fetchQuery(meQuery());
        setUserProfile(profile);

        // The role saved with the draft. Older drafts have none: if your email is on Party B, you're the contractor.
        const savedRole = localStorage.getItem(`${storageKey}_role`);
        const email = profile.user.email?.toLowerCase();
        if (savedRole === 'client' || savedRole === 'contractor') role = savedRole;
        else role = email && initialFormData.PARTY_B_EMAIL?.toLowerCase().trim() === email ? 'contractor' : 'client';
        setRole(role);
      } catch (err) {
        console.error("Failed to fetch user profile for auto-fill", err);
      }

      // Old drafts may hold free text where a field is now a list; core fields get their defaults.
      const clean = template.sanitizeValues(initialFormData);
      setFormData(fillOwnSide({ ...clean, ...template.coreDefaults(clean) }, role, profile));
      setIsInitialized(true);
    }

    loadData();
  }, [contractType, template, queryClient]);

  // 2. Save data to LocalStorage whenever it changes
  useEffect(() => {
    // Only save if we've finished the initial load, 
    // otherwise we might overwrite saved data with empty state.
    if (isInitialized) {
      const storageKey = `contract_draft_${contractType}`;
      localStorage.setItem(storageKey, JSON.stringify(formData));
      localStorage.setItem(`${storageKey}_clauses`, JSON.stringify(selectedClauses));
      if (creatorRole) localStorage.setItem(`${storageKey}_role`, creatorRole);
    }
  }, [formData, selectedClauses, creatorRole, isInitialized, contractType]);

  // --- PERSISTENCE LOGIC END ---

  const setCreatorRole = useCallback((role: CreatorRole) => {
    if (role === creatorRole) return;
    setRole(role);
    setFormData((prev) => fillOwnSide(creatorRole ? swapSides(prev) : prev, role, userProfile));
  }, [creatorRole, userProfile]);

  const updateField = useCallback((key: string, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }, []);

  const updateFields = useCallback((fields: Partial<PlaceholderValueMap>) => {
    setFormData((prev) => ({ ...prev, ...fields }));
  }, []);

  const toggleClause = useCallback((clauseId: string) => {
    const turningOn = !selectedClauses.includes(clauseId);
    setSelectedClauses((prev) => (prev.includes(clauseId) ? prev.filter((id) => id !== clauseId) : [...prev, clauseId]));
    if (turningOn) {
      const entry = template.clauseCatalog.find((c) => c.id === clauseId);
      if (entry) setFormData((prev) => ({ ...prev, ...template.defaultsFor(entry.fields, prev) }));
    }
  }, [selectedClauses, template]);

  const resetForm = useCallback(() => {
    const storageKey = `contract_draft_${contractType}`;
    localStorage.removeItem(storageKey);
    localStorage.removeItem(`${storageKey}_clauses`);
    localStorage.removeItem(`${storageKey}_role`);
    // Your own side is filled in again: your email is locked, so it can't be typed back.
    const role: CreatorRole = userProfile ? 'client' : null;
    setRole(role);
    setFormData(fillOwnSide(template.coreDefaults({}), role, userProfile));
    setSelectedClauses([]);
  }, [contractType, template, userProfile]);

  // Memoised, so the builder's pages only re-render when something they show has changed.
  const value = useMemo<ContractContextType>(() => ({
    contractType,
    template,
    formData,
    updateField,
    updateFields,
    selectedClauses,
    toggleClause,
    resetForm,
    isInitialized,
    userProfile,
    creatorRole,
    setCreatorRole
  }), [contractType, template, formData, updateField, updateFields, selectedClauses, toggleClause, resetForm, isInitialized, userProfile, creatorRole, setCreatorRole]);

  return (
    <ContractContext.Provider value={value}>
      {/* Optional: You can wrap {children} in a loading check 
        if you don't want the user to see empty fields for a split second 
      */}
      {isInitialized ? children : (
        <div className="grid h-96 place-items-center rounded-[1.75rem] bg-hv-card">
          <div className="flex items-center gap-3 text-[15px] text-hv-sub">
            <span className="size-4 animate-spin rounded-full border-2 border-hv-line border-t-hv-brand" />
            Opening your draft…
          </div>
        </div>
      )}
    </ContractContext.Provider>
  );
}

export function useContract() {
  const context = useContext(ContractContext);
  if (!context) {
    throw new Error("useContract must be used inside ContractProvider.");
  }
  return context;
}

export type { ContractContextType, PlaceholderValueMap };