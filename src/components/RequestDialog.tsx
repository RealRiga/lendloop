"use client";

import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import type { ToolCardData } from "./ToolCard";

type Props = {
  tool: ToolCardData | null;
  onClose: () => void;
  onRequest: (toolId: string, startAt: number, dueAt: number) => Promise<void>;
};

function localDate(value: Date) {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 10);
}

function dateAfterDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

function futureDate(days: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function RequestDialog({ tool, onClose, onRequest }: Props) {
  return (
    <Dialog open={Boolean(tool)} onClose={onClose} fullWidth maxWidth="xs">
      {tool && (
        <RequestDialogForm
          key={tool.id}
          tool={tool}
          onClose={onClose}
          onRequest={onRequest}
        />
      )}
    </Dialog>
  );
}

function RequestDialogForm({
  tool,
  onClose,
  onRequest,
}: {
  tool: ToolCardData;
  onClose: () => void;
  onRequest: Props["onRequest"];
}) {
  const minStartDate = futureDate(1);
  const [startDate, setStartDate] = useState(minStartDate);
  const [dueDate, setDueDate] = useState(() => dateAfterDays(minStartDate, 1));
  const [saving, setSaving] = useState(false);
  const maxDueDate = startDate ? dateAfterDays(startDate, 90) : "";

  const submit = async () => {
    setSaving(true);
    try {
      const startAt = new Date(`${startDate}T12:00:00`).getTime();
      const dueAt = new Date(`${dueDate}T12:00:00`).getTime();
      await onRequest(tool.id, startAt, dueAt);
      onClose();
    } catch {
      // The parent displays the request error and leaves the dates available to retry.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogTitle>Borrow {tool.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Pick the dates you have in mind. The lender will confirm the request.
          </Typography>
          <TextField
            label="Pick-up date"
            type="date"
            value={startDate}
            onChange={(event) => {
              const nextStartDate = event.target.value;
              setStartDate(nextStartDate);
              if (!nextStartDate) {
                setDueDate("");
                return;
              }
              if (dueDate <= nextStartDate || dueDate > dateAfterDays(nextStartDate, 90)) {
                setDueDate(dateAfterDays(nextStartDate, 1));
              }
            }}
            slotProps={{ htmlInput: { min: minStartDate }, inputLabel: { shrink: true } }}
          />
          <TextField
            label="Return by"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            slotProps={{
              htmlInput: {
                min: startDate ? dateAfterDays(startDate, 1) : minStartDate,
                max: maxDueDate || undefined,
              },
              inputLabel: { shrink: true },
            }}
          />
          <Typography variant="caption" color="text.secondary">
            Requests must start tomorrow or later and last no more than 90 days.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} color="inherit">Cancel</Button>
        <Button
          onClick={submit}
          variant="contained"
          disabled={
            !startDate ||
            !dueDate ||
            startDate < minStartDate ||
            dueDate <= startDate ||
            dueDate > maxDueDate ||
            saving
          }
        >
          {saving ? "Sending…" : "Send request"}
        </Button>
      </DialogActions>
    </>
  );
}
