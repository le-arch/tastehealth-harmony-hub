import React from "react";
import { Label } from "@/components/ui/label";
import LanguageToggle from "@/components/LanguageToggle";

interface LanguageSelectorProps {
  currentLanguage: string;
  onLanguageChange: (language: string) => void;
  label: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ currentLanguage, onLanguageChange, label }) => (
  <div className="space-y-1.5">
    <Label>{label}</Label>
    <LanguageToggle value={currentLanguage} onChange={onLanguageChange} />
  </div>
);
