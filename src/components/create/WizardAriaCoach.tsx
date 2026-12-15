import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Send, Sparkles } from 'lucide-react';
import {
  answerAriaQuestion,
  getWizardStepGuidance,
  type AriaAnswer,
} from '@/lib/ariaAssistant';
import type { BuildingType, DistrictId, MemoryCategory, MemoryPrivacy } from '@/lib/api/types';

interface WizardAriaCoachProps {
  stepIndex: number;
  isNewUserOnboarding: boolean;
  category: MemoryCategory;
  districtId: DistrictId;
  buildingType: BuildingType;
  kind: 'memory' | 'unfinished';
  privacy: MemoryPrivacy;
  titleLength: number;
  storyLength: number;
  hasPhoto: boolean;
  confirmedRights: boolean;
  buildingCount: number;
}

export const WizardAriaCoach: React.FC<WizardAriaCoachProps> = ({
  stepIndex,
  isNewUserOnboarding,
  category,
  districtId,
  buildingType,
  kind,
  privacy,
  titleLength,
  storyLength,
  hasPhoto,
  confirmedRights,
  buildingCount,
}) => {
  const [expanded, setExpanded] = useState(isNewUserOnboarding);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<AriaAnswer | null>(null);

  useEffect(() => {
    if (isNewUserOnboarding) {
      setExpanded(true);
    }
  }, [isNewUserOnboarding]);

  useEffect(() => {
    setReply(null);
  }, [stepIndex]);

  const guidance = getWizardStepGuidance(stepIndex, {
    category,
    districtId,
    buildingType,
    kind,
    privacy,
    titleLength,
    storyLength,
    hasPhoto,
    confirmedRights,
  });

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    setReply(
      answerAriaQuestion(trimmed, {
        isSignedIn: true,
        isNewUserOnboarding,
        buildingCount,
        wizardStep: stepIndex,
      })
    );
    setQuestion('');
  };

  return (
    <div
      data-aria-coach="true"
      className="mb-5 rounded-xl border border-gold/30 bg-midnight/65 px-4 py-3 text-cream"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
          <span className="font-ui-label text-[11px] uppercase tracking-[0.16em] text-gold">
            Aria · {guidance.stepTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded-full border border-muted-blue/30 px-2.5 py-1 font-ui-label text-[11px] text-muted-blue transition hover:border-gold/45 hover:text-cream"
        >
          <span>{expanded ? 'Hide guide' : 'Aria help'}</span>
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2.5 border-t border-gold/15 pt-2.5">
          <p className="text-xs leading-relaxed text-cream/90">{guidance.tip}</p>
          <p className="text-[11px] italic text-gold/90">{guidance.readyHint}</p>

          {reply && (
            <div className="rounded-lg border border-gold/25 bg-slate-deep/75 px-3 py-2 text-xs leading-relaxed text-cream/90">
              {reply.answer}
            </div>
          )}

          <form onSubmit={handleAsk} className="flex items-center gap-2">
            <label htmlFor="wizard-aria-question" className="sr-only">
              Ask Aria a question about this step
            </label>
            <input
              id="wizard-aria-question"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                }
              }}
              placeholder="Ask Aria anything about this step..."
              className="flex-1 rounded-lg border border-muted-blue/25 bg-slate-deep/70 px-3 py-1.5 text-xs text-cream placeholder:text-muted-blue/70 focus:border-gold focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Ask Aria"
              className="inline-flex items-center gap-1 rounded-lg border border-gold/50 bg-gold/20 px-3 py-1.5 font-ui-label text-[11px] text-cream transition hover:bg-gold/30"
            >
              <Send className="h-3 w-3 text-gold" aria-hidden="true" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
