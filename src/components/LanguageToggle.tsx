import React from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Languages } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { SUPPORTED_LANGUAGES } from '@/i18n/supportedLanguages';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useState } from 'react';

const LanguageToggle: React.FC<{ value?: string; onChange?: (language: string) => void }> = ({ value, onChange }) => {
  const { language: activeLanguage, setLanguage } = useLanguage();
  const language = value ?? activeLanguage;
  const changeLanguage = onChange ?? setLanguage;
  const [customOpen, setCustomOpen] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const selectedName = SUPPORTED_LANGUAGES.find((item) => item.code === language)?.name || language.toUpperCase();
  const applyLanguage = () => {
    const code = customCode.trim();
    if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(code)) return;
    changeLanguage(code);
    setCustomOpen(false);
  };

  return (
    <>
      <Select value={language} onValueChange={(value) => {
        if (value === '__custom__') {
          setCustomCode(SUPPORTED_LANGUAGES.some((item) => item.code === language) ? '' : language);
          setCustomOpen(true);
        } else changeLanguage(value);
      }}>
        <SelectTrigger className="h-9 w-[148px] rounded-full" aria-label="Choose language">
          <Languages className="h-4 w-4 shrink-0 text-primary" />
          <span data-no-translate className="truncate">{selectedName}</span>
        </SelectTrigger>
        <SelectContent align="end" className="max-h-80">
          {SUPPORTED_LANGUAGES.map(({ code, name }) => <SelectItem data-no-translate key={code} value={code}>{name}</SelectItem>)}
          <SelectItem value="__custom__">Other language…</SelectItem>
        </SelectContent>
      </Select>
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose another language</DialogTitle>
            <DialogDescription>Enter a Google Translate language code, such as fil, sw, or zh-CN.</DialogDescription>
          </DialogHeader>
          <Input autoFocus value={customCode} onChange={(event) => setCustomCode(event.target.value)} placeholder="Language code" onKeyDown={(event) => { if (event.key === 'Enter') applyLanguage(); }} />
          <DialogFooter><Button onClick={applyLanguage} disabled={!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(customCode.trim())}>Use language</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default LanguageToggle;
