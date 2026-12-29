"use client";

import { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { TOOL_CATEGORIES, TOOL_CONDITIONS } from "@/lib/constants";
import type { ToolCardData } from "./ToolCard";

export type ToolInput = {
  name: string;
  category: (typeof TOOL_CATEGORIES)[number];
  condition: (typeof TOOL_CONDITIONS)[number];
  description: string;
};

const emptyTool: ToolInput = {
  name: "",
  category: "Power tools",
  condition: "Good",
  description: "",
};

type Props = {
  open: boolean;
  initialTool?: ToolCardData | null;
  onClose: () => void;
  onSave: (values: ToolInput) => Promise<void>;
};

export function ToolFormDialog({ open, initialTool, onClose, onSave }: Props) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      {open && (
        <ToolFormContent
          key={initialTool?.id ?? "new-tool"}
          initialTool={initialTool}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Dialog>
  );
}

function ToolFormContent({
  initialTool,
  onClose,
  onSave,
}: Omit<Props, "open">) {
  const [values, setValues] = useState<ToolInput>(() => initialTool
    ? {
        name: initialTool.name,
        category: TOOL_CATEGORIES.find((item) => item === initialTool.category) ?? "Other",
        condition: TOOL_CONDITIONS.find((item) => item === initialTool.condition) ?? "Good",
        description: initialTool.description ?? "",
      }
    : emptyTool);
  const [saving, setSaving] = useState(false);

  const update = <Field extends keyof ToolInput>(field: Field, value: ToolInput[Field]) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const submit = async () => {
    setSaving(true);
    try {
      await onSave(values);
      onClose();
    } catch {
      // The parent displays the mutation error and keeps the form open for correction.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogTitle>{initialTool ? "Edit your listing" : "List a tool"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            label="Tool name"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            slotProps={{ htmlInput: { maxLength: 80 } }}
            required
          />
          <TextField
            select
            label="Category"
            value={values.category}
            onChange={(event) => {
              const nextCategory = TOOL_CATEGORIES.find((item) => item === event.target.value);
              if (nextCategory) update("category", nextCategory);
            }}
          >
            {TOOL_CATEGORIES.map((category) => <MenuItem key={category} value={category}>{category}</MenuItem>)}
          </TextField>
          <TextField
            select
            label="Condition"
            value={values.condition}
            onChange={(event) => {
              const nextCondition = TOOL_CONDITIONS.find((item) => item === event.target.value);
              if (nextCondition) update("condition", nextCondition);
            }}
          >
            {TOOL_CONDITIONS.map((condition) => <MenuItem key={condition} value={condition}>{condition}</MenuItem>)}
          </TextField>
          <TextField
            label="A short description"
            value={values.description}
            onChange={(event) => update("description", event.target.value)}
            multiline
            minRows={3}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            helperText={`${values.description.length}/500`}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} color="inherit">Cancel</Button>
        <Button onClick={submit} variant="contained" disabled={saving || values.name.trim().length < 2}>
          {saving ? "Saving…" : "Save listing"}
        </Button>
      </DialogActions>
    </>
  );
}
