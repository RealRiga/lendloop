"use client";

import HandymanOutlinedIcon from "@mui/icons-material/HandymanOutlined";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { designTokens } from "@/theme/tokens";

export type ToolCardData = {
  id: string;
  name: string;
  category: string;
  condition?: string;
  description?: string;
  ownerName?: string;
  ownerTrusted?: boolean;
  isAvailable?: boolean;
  isMine?: boolean;
};

const categoryColors: Record<string, string> = {
  "Power tools": "#eee8dc",
  Garden: "#e7eee6",
  Kitchen: "#f5e9df",
  Camping: "#e5ecec",
  "Hand tools": "#efe9e2",
  Other: "#ece9f0",
};

type Props = {
  tool: ToolCardData;
  publicOnly?: boolean;
  onRequest?: (tool: ToolCardData) => void;
};

export function ToolCard({ tool, publicOnly = false, onRequest }: Props) {
  return (
    <Box className="tool-card">
      <Box
        className="tool-card__art"
        sx={{ backgroundColor: categoryColors[tool.category] ?? categoryColors.Other }}
      >
        <Box className="tool-card__icon">
          <HandymanOutlinedIcon sx={{ fontSize: 33, color: designTokens.colors.green }} />
        </Box>
        <Chip label={tool.category} size="small" className="category-chip" />
      </Box>
      <Box className="tool-card__content">
        <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <Typography className="tool-card__name">{tool.name}</Typography>
          {!publicOnly && (
            <Chip
              label={tool.isAvailable ? "Available" : "On loan"}
              size="small"
              className={tool.isAvailable ? "availability-chip" : "busy-chip"}
            />
          )}
        </Stack>
        {!publicOnly && tool.condition && (
          <Typography className="tool-card__condition">{tool.condition} condition</Typography>
        )}
        {!publicOnly && tool.description && (
          <Typography className="tool-card__description">{tool.description}</Typography>
        )}
        {!publicOnly && (
          <Stack className="tool-card__footer" direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
              <Typography className="tool-card__owner">From {tool.ownerName}</Typography>
              {tool.ownerTrusted && (
                <VerifiedRoundedIcon aria-label="Trusted lender" sx={{ fontSize: 16, color: designTokens.colors.green }} />
              )}
            </Stack>
            {!tool.isMine && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => onRequest?.(tool)}
              >
                Request
              </Button>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
