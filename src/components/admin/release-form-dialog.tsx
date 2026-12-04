"use client";

import { useState } from "react";
import {
  Save,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  Sparkles,
  Bug,
  AlertTriangle,
  Tag,
} from "lucide-react";
import { useCreateRelease } from "@/lib/api-hooks";
import type { ReleaseType } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

const RELEASE_TYPES: { value: ReleaseType; label: string; hint: string }[] = [
  { value: "major", label: "Major", hint: "Breaking changes · vN.0.0" },
  { value: "minor", label: "Minor", hint: "Backwards-compatible features · vN.X.0" },
  { value: "patch", label: "Patch", hint: "Bug fixes only · vN.X.Y" },
  { value: "hotfix", label: "Hotfix", hint: "Urgent production fix" },
];

interface ReleaseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReleaseFormDialog({ open, onOpenChange }: ReleaseFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Key-remount so the form state resets whenever the dialog is reopened.
        key={open ? "open" : "closed"}
        className="glass-strong max-h-[92vh] gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <ReleaseFormBody onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ReleaseFormBody({ onDone }: { onDone: () => void }) {
  const createMutation = useCreateRelease();

  const [version, setVersion] = useState("");
  const [releaseTitle, setReleaseTitle] = useState("");
  const [releaseType, setReleaseType] = useState<ReleaseType>("minor");
  const [gitCommitOrBuild, setGitCommitOrBuild] = useState("");

  const [newFeatures, setNewFeatures] = useState<string[]>([""]);
  const [bugFixes, setBugFixes] = useState<string[]>([""]);
  const [breakingChanges, setBreakingChanges] = useState<string[]>([]);

  const error = createMutation.error?.message;

  const cleanedFeatures = newFeatures.map((s) => s.trim()).filter(Boolean);
  const cleanedFixes = bugFixes.map((s) => s.trim()).filter(Boolean);
  const cleanedBreaking = breakingChanges.map((s) => s.trim()).filter(Boolean);

  const versionValid = /^v?\d+\.\d+\.\d+([.-]\w+)?$/.test(version.trim());
  const canSubmit =
    versionValid &&
    releaseTitle.trim() !== "" &&
    !createMutation.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    createMutation.mutate(
      {
        version: version.trim(),
        releaseTitle: releaseTitle.trim(),
        releaseType,
        newFeatures: cleanedFeatures,
        bugFixes: cleanedFixes,
        breakingChanges: cleanedBreaking,
        gitCommitOrBuild: gitCommitOrBuild.trim() || undefined,
      },
      { onSuccess: onDone }
    );
  };

  return (
    <>
      <DialogHeader className="border-b border-border/60 p-5 pr-12">
        <DialogTitle className="flex items-center gap-2">
          <Tag className="size-4 text-primary" />
          Publish New Version
        </DialogTitle>
        <DialogDescription>
          Log a new release entry. This becomes part of the version timeline
          visible to admins and (optionally) the public.
        </DialogDescription>
      </DialogHeader>

      <div className="max-h-[calc(92vh-200px)] space-y-5 overflow-y-auto custom-scroll p-5">
        {/* Core fields */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="rf-version">Version</Label>
            <Input
              id="rf-version"
              placeholder="v1.2.0"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="font-mono"
            />
            {version && !versionValid && (
              <p className="text-xs text-rose-300">
                Use the format v1.2.0 or 1.2.0
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="rf-type">Release Type</Label>
            <Select value={releaseType} onValueChange={(v) => setReleaseType(v as ReleaseType)}>
              <SelectTrigger id="rf-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RELEASE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    <div className="flex flex-col">
                      <span>{t.label}</span>
                      <span className="text-xs text-muted-foreground">{t.hint}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="rf-title">Release Title</Label>
          <Input
            id="rf-title"
            placeholder="e.g. Faster checkout + improved calendar sync"
            value={releaseTitle}
            onChange={(e) => setReleaseTitle(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="rf-commit">
            Git Commit or Build ID{" "}
            <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="rf-commit"
            placeholder="e.g. a1b2c3d or build-2024-08-14"
            value={gitCommitOrBuild}
            onChange={(e) => setGitCommitOrBuild(e.target.value)}
            className="font-mono text-sm"
          />
        </div>

        <Separator className="bg-border/60" />

        {/* New Features */}
        <DynamicList
          title="New Features"
          icon={Sparkles}
          iconColor="text-emerald-300"
          accent="emerald"
          items={newFeatures}
          onChange={setNewFeatures}
          addLabel="Add Feature"
          placeholder="Describe a new feature in one line"
        />

        {/* Bug Fixes */}
        <DynamicList
          title="Bug Fixes"
          icon={Bug}
          iconColor="text-sky-300"
          accent="sky"
          items={bugFixes}
          onChange={setBugFixes}
          addLabel="Add Fix"
          placeholder="Describe a bug that was fixed"
        />

        {/* Breaking Changes (optional) */}
        <DynamicList
          title="Breaking Changes"
          icon={AlertTriangle}
          iconColor="text-rose-300"
          accent="rose"
          items={breakingChanges}
          onChange={setBreakingChanges}
          addLabel="Add Breaking Change"
          placeholder="Describe anything that may break for existing users"
          optional
        />

        {error && (
          <div className="flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <DialogFooter className="border-t border-border/60 bg-secondary/20 p-4">
        <Button variant="outline" onClick={onDone} disabled={createMutation.isPending}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {createMutation.isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Publishing…
            </>
          ) : (
            <>
              <Save className="size-4" />
              Publish Release
            </>
          )}
        </Button>
      </DialogFooter>
    </>
  );
}

interface DynamicListProps {
  title: string;
  icon: typeof Sparkles;
  iconColor: string;
  accent: "emerald" | "sky" | "rose";
  items: string[];
  onChange: (next: string[]) => void;
  addLabel: string;
  placeholder: string;
  optional?: boolean;
}

const ACCENT_BORDER: Record<DynamicListProps["accent"], string> = {
  emerald: "border-emerald-500/30 focus-within:border-emerald-500/60",
  sky: "border-sky-500/30 focus-within:border-sky-500/60",
  rose: "border-rose-500/30 focus-within:border-rose-500/60",
};

const ACCENT_BTN: Record<DynamicListProps["accent"], string> = {
  emerald: "text-emerald-300 hover:bg-emerald-500/10",
  sky: "text-sky-300 hover:bg-sky-500/10",
  rose: "text-rose-300 hover:bg-rose-500/10",
};

function DynamicList({
  title,
  icon: Icon,
  iconColor,
  accent,
  items,
  onChange,
  addLabel,
  placeholder,
  optional,
}: DynamicListProps) {
  const update = (i: number, value: string) => {
    const next = items.slice();
    next[i] = value;
    onChange(next);
  };
  const remove = (i: number) => {
    onChange(items.filter((_, idx) => idx !== i));
  };
  const add = () => onChange([...items, ""]);

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <Icon className={`size-4 ${iconColor}`} />
        <Label className="text-sm font-medium text-foreground">{title}</Label>
        {optional && (
          <span className="text-xs text-muted-foreground">(optional)</span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {items.filter((s) => s.trim()).length}{" "}
          {items.filter((s) => s.trim()).length === 1 ? "entry" : "entries"}
        </span>
      </div>

      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/60 px-3 py-3 text-center text-xs text-muted-foreground">
            Nothing added yet.
          </div>
        ) : (
          items.map((value, i) => (
            <div
              key={`${title}-${i}`}
              className={`flex items-center gap-2 rounded-md border bg-secondary/20 px-2 py-1.5 ${ACCENT_BORDER[accent]}`}
            >
              <span className="flex size-5 shrink-0 items-center justify-center text-xs text-muted-foreground">
                {i + 1}.
              </span>
              <Input
                value={value}
                onChange={(e) => update(i, e.target.value)}
                placeholder={placeholder}
                className="h-8 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={`size-7 shrink-0 ${ACCENT_BTN[accent]}`}
                onClick={() => remove(i)}
                aria-label={`Remove ${title.toLowerCase()} #${i + 1}`}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={add}
        className={`gap-1.5 px-2 text-xs ${ACCENT_BTN[accent]}`}
      >
        <Plus className="size-3.5" />
        {addLabel}
      </Button>
    </section>
  );
}

export default ReleaseFormDialog;
