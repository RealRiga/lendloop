"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SignInButton, UserButton, useUser } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import type { Id } from "../../convex/_generated/dataModel";
import { api } from "../../convex/_generated/api";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import HandshakeOutlinedIcon from "@mui/icons-material/HandshakeOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import LoopRoundedIcon from "@mui/icons-material/LoopRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Container,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { DASHBOARD_TABS, TOOL_CATEGORIES } from "@/lib/constants";
import { designTokens } from "@/theme/tokens";
import { RequestDialog } from "./RequestDialog";
import { ToolCard, type ToolCardData } from "./ToolCard";
import { ToolFormDialog, type ToolInput } from "./ToolFormDialog";

type DashboardTab = (typeof DASHBOARD_TABS)[number] | "Admin";

type LoanItem = {
  id: string;
  toolName: string;
  borrowerName: string;
  lenderName: string;
  startAt: number;
  dueAt: number;
  status: "pending" | "approved" | "declined" | "returned";
  isBorrower: boolean;
  events: Array<{
    id: string;
    eventType: "request_notification" | "overdue_reminder";
    status: "sent" | "failed";
    createdAt: number;
  }>;
};

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : "The action could not be completed.";
}

function dateLabel(value: number) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(value);
}

function activityLabel(event: LoanItem["events"][number]) {
  const action = event.eventType === "overdue_reminder" ? "Reminder" : "Request update";
  const result = event.status === "sent" ? "sent" : "failed";
  return `${action} ${result} ${dateLabel(event.createdAt)}`;
}

export function AppDashboard() {
  const { isLoaded, isSignedIn } = useUser();
  const { isAuthenticated: isConvexAuthenticated } = useConvexAuth();
  const canQueryAuthenticatedData = Boolean(isSignedIn && isConvexAuthenticated);
  const [activeTab, setActiveTab] = useState<DashboardTab>("Browse");
  const [category, setCategory] = useState("All categories");
  const [search, setSearch] = useState("");
  const [toolDialogOpen, setToolDialogOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<ToolCardData | null>(null);
  const [requestTool, setRequestTool] = useState<ToolCardData | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busyLoanId, setBusyLoanId] = useState<string | null>(null);

  const ensureProfile = useMutation(api.users.ensureProfile);
  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const createRequest = useMutation(api.loans.request);
  const updateLoanStatus = useMutation(api.loans.updateStatus);
  const setTrusted = useMutation(api.users.markTrustedLender);

  useEffect(() => {
    if (isLoaded && canQueryAuthenticatedData) {
      void ensureProfile({}).catch((reason: unknown) => setError(messageFrom(reason)));
    }
  }, [canQueryAuthenticatedData, ensureProfile, isLoaded]);

  const publicTools = useQuery(api.tools.listPublic, {});
  const profile = useQuery(api.users.currentProfile, canQueryAuthenticatedData ? {} : "skip");
  const allTools = useQuery(
    api.tools.listAll,
    canQueryAuthenticatedData ? {} : "skip",
  );
  const loans = useQuery(
    api.loans.myDashboard,
    canQueryAuthenticatedData ? {} : "skip",
  ) as LoanItem[] | undefined;
  const adminLoans = useQuery(
    api.loans.allForAdmin,
    canQueryAuthenticatedData && profile?.role === "admin" ? {} : "skip",
  );
  const adminLenders = useQuery(
    api.loans.adminLenders,
    canQueryAuthenticatedData && profile?.role === "admin" ? {} : "skip",
  );

  const filteredTools = useMemo(
    () => (allTools ?? []).filter((tool) =>
      (category === "All categories" || tool.category === category) &&
      tool.name.toLowerCase().includes(search.toLowerCase()),
    ),
    [allTools, category, search],
  );
  const activeAdminLoanCount = (adminLoans ?? []).filter(
    (loan) => loan.status === "pending" || loan.status === "approved",
  ).length;
  const trustedLenderCount = (adminLenders ?? []).filter(
    (lender) => lender.trustedLender,
  ).length;

  const perform = async (action: () => Promise<unknown>, success: string) => {
    setError("");
    try {
      await action();
      setNotice(success);
      return true;
    } catch (reason) {
      setError(messageFrom(reason));
      return false;
    }
  };

  const saveTool = async (values: ToolInput) => {
    const saved = editingTool
      ? await perform(
        () => updateTool({ toolId: editingTool.id as Id<"tools">, ...values }),
        "Your listing has been updated.",
      )
      : await perform(() => createTool(values), "Your tool is on the shelf.");
    if (!saved) throw new Error("Listing could not be saved.");
  };

  const deleteTool = async (tool: ToolCardData) => {
    if (!window.confirm(`Remove "${tool.name}" from the community shelf?`)) return;
    await perform(
      () => removeTool({ toolId: tool.id as Id<"tools"> }),
      "The listing has been removed.",
    );
  };

  const requestBorrow = async (toolId: string, startAt: number, dueAt: number) => {
    const sent = await perform(
      () => createRequest({ toolId: toolId as Id<"tools">, startAt, dueAt }),
      "Your request was sent to the lender.",
    );
    if (!sent) throw new Error("Borrow request could not be sent.");
  };

  const changeLoan = async (
    loan: LoanItem,
    status: "approved" | "declined" | "returned",
  ) => {
    setBusyLoanId(loan.id);
    await perform(
      () => updateLoanStatus({ loanId: loan.id as Id<"loans">, status }),
      status === "returned" ? "Marked as returned." : `Request ${status}.`,
    );
    setBusyLoanId(null);
  };

  if (!isLoaded || (isSignedIn && (!isConvexAuthenticated || allTools === undefined))) {
    return <Box className="loading-state"><CircularProgress /><Typography>Setting up your neighborhood shelf…</Typography></Box>;
  }

  if (!isSignedIn) {
    const tools = (publicTools ?? []).map((tool) => ({
      id: tool.id,
      name: tool.name,
      category: tool.category,
    }));
    return (
      <Box className="app-shell">
        <header className="topbar">
          <Container maxWidth="lg" className="topbar__inner">
            <Link className="brand" href="/"><span className="brand__mark"><HandshakeOutlinedIcon /></span><span>LendLoop</span></Link>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <span className="topbar__note">A little more sharing, right around the corner.</span>
              <SignInButton mode="modal">
                <Button className="button-dark" endIcon={<ArrowForwardRoundedIcon />}>Sign in</Button>
              </SignInButton>
            </Stack>
          </Container>
        </header>
        <Container maxWidth="lg">
          <section className="public-hero">
            <div className="eyebrow"><span className="eyebrow__dot" /> NEIGHBORHOOD TOOL LIBRARY</div>
            <Typography component="h1" className="public-hero__title">Borrow what you need.<br /><em>Lend what you don’t.</em></Typography>
            <Typography className="public-hero__sub">Tools are better when they bring neighbors together.</Typography>
            <SignInButton mode="modal">
              <Button className="button-dark button-large" endIcon={<ArrowForwardRoundedIcon />}>Sign in to lend or borrow</Button>
            </SignInButton>
          </section>
          <section className="shelf-section public-shelf">
            <Box className="section-heading">
              <Box><div className="eyebrow">THE COMMUNITY SHELF</div><Typography component="h2" className="section-title">Available to borrow</Typography></Box>
              <Typography className="section-subtitle">{tools.length} {tools.length === 1 ? "tool" : "tools"} shared by your neighbors</Typography>
            </Box>
            {publicTools === undefined ? (
              <Box className="loading-inline"><CircularProgress size={24} /></Box>
            ) : tools.length ? (
              <Box className="tool-grid">{tools.map((tool) => <ToolCard key={tool.id} tool={tool} publicOnly />)}</Box>
            ) : (
              <Box className="empty-panel"><Typography className="empty-panel__title">The shelf is waiting.</Typography><Typography>Sign in and be the first neighbor to share a tool.</Typography></Box>
            )}
          </section>
        </Container>
        <Footer />
      </Box>
    );
  }

  const myListings = (allTools ?? []).filter((tool) => tool.isMine);
  const myRequests = (loans ?? []).filter((loan) => loan.isBorrower);
  const incomingRequests = (loans ?? []).filter((loan) => !loan.isBorrower);

  return (
    <Box className="app-shell dashboard-shell">
      <header className="topbar">
        <Container maxWidth="lg" className="topbar__inner">
          <Link className="brand" href="/"><span className="brand__mark"><HandshakeOutlinedIcon /></span><span>LendLoop</span></Link>
          <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
            <span className="topbar__note">A little more sharing, right around the corner.</span>
            <UserButton />
          </Stack>
        </Container>
      </header>
      <Container maxWidth="lg" className="dashboard-content">
        <Box className="dashboard-intro">
          <Box>
            <div className="eyebrow">YOUR NEIGHBORHOOD, IN THE LOOP</div>
            <Typography component="h1" className="dashboard-title">Good morning, neighbor.</Typography>
            <Typography className="dashboard-subtitle">A little sharing goes a long way.</Typography>
          </Box>
          <Button
            className="button-dark"
            startIcon={<AddRoundedIcon />}
            onClick={() => { setEditingTool(null); setToolDialogOpen(true); }}
          >
            List a tool
          </Button>
        </Box>

        <Box className="dashboard-tools">
          <Tabs value={activeTab} onChange={(_, value) => setActiveTab(value)} variant="scrollable" scrollButtons="auto">
            {DASHBOARD_TABS.map((tab) => <Tab key={tab} label={tab} value={tab} />)}
            {profile?.role === "admin" && <Tab label="Admin" value="Admin" />}
          </Tabs>
          {activeTab === "Browse" && (
            <Stack className="filter-bar" direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <TextField
                placeholder="Find a tool"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }}
              />
              <TextField select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
                <MenuItem value="All categories">All categories</MenuItem>
                {TOOL_CATEGORIES.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}
              </TextField>
            </Stack>
          )}

          {activeTab === "Browse" && (
            filteredTools.length
              ? <Box className="tool-grid">{filteredTools.map((tool) => (
                  <ToolCard key={tool.id} tool={tool} onRequest={setRequestTool} />
                ))}</Box>
              : <EmptyState title="Nothing on the shelf just yet." detail="Try another search, or add a tool of your own." />
          )}

          {activeTab === "My listings" && (
            myListings.length
              ? <Box className="tool-grid">{myListings.map((tool) => (
                  <Box key={tool.id}>
                    <ToolCard tool={tool} />
                    <Stack direction="row" spacing={1} className="listing-actions">
                      <Button size="small" onClick={() => { setEditingTool(tool); setToolDialogOpen(true); }}>Edit listing</Button>
                      <Button size="small" color="error" onClick={() => void deleteTool(tool)}>Remove</Button>
                    </Stack>
                  </Box>
                ))}</Box>
              : <EmptyState title="Your shelf is still empty." detail="Share a tool and help someone nearby get a job done." action={() => { setEditingTool(null); setToolDialogOpen(true); }} />
          )}

          {activeTab === "My requests" && <LoanList loans={myRequests} empty="No requests yet. Find a tool and ask a neighbor to borrow it." onChange={changeLoan} busyLoanId={busyLoanId} />}
          {activeTab === "Incoming" && <LoanList loans={incomingRequests} empty="No incoming requests right now. Thanks for being ready to share." onChange={changeLoan} busyLoanId={busyLoanId} />}
          {activeTab === "Admin" && profile?.role === "admin" && (
            <Box className="admin-panel">
              <Box className="admin-heading">
                <Box>
                  <div className="eyebrow"><span className="eyebrow__dot" /> COMMUNITY ADMINISTRATION</div>
                  <Typography component="h2" className="panel-title">Neighborhood overview</Typography>
                  <Typography className="panel-subtitle">A clear view of lending activity and community members.</Typography>
                </Box>
                <Chip className="admin-role-chip" label="Administrator" />
              </Box>

              <Box className="admin-metrics">
                <Box className="admin-metric-card">
                  <Box className="admin-metric-icon admin-metric-icon--green"><Inventory2OutlinedIcon /></Box>
                  <Box>
                    <Typography className="admin-metric-label">Total loans</Typography>
                    <Typography className="admin-metric-value">{adminLoans ? adminLoans.length : "—"}</Typography>
                    <Typography className="admin-metric-caption">All-time requests</Typography>
                  </Box>
                </Box>
                <Box className="admin-metric-card">
                  <Box className="admin-metric-icon admin-metric-icon--orange"><LoopRoundedIcon /></Box>
                  <Box>
                    <Typography className="admin-metric-label">In progress</Typography>
                    <Typography className="admin-metric-value">{adminLoans ? activeAdminLoanCount : "—"}</Typography>
                    <Typography className="admin-metric-caption">Pending or approved</Typography>
                  </Box>
                </Box>
                <Box className="admin-metric-card">
                  <Box className="admin-metric-icon admin-metric-icon--sage"><VerifiedUserOutlinedIcon /></Box>
                  <Box>
                    <Typography className="admin-metric-label">Trusted lenders</Typography>
                    <Typography className="admin-metric-value">{adminLenders ? trustedLenderCount : "—"}</Typography>
                    <Typography className="admin-metric-caption">Community members</Typography>
                  </Box>
                </Box>
              </Box>

              <Box className="admin-sections">
                <Box className="admin-section">
                  <Box className="admin-section-heading">
                    <Box>
                      <Typography component="h3" className="admin-section-title">Community members</Typography>
                      <Typography className="admin-section-caption">Manage trusted-lender status</Typography>
                    </Box>
                    <Chip size="small" label={adminLenders?.length ?? "…"} className="admin-count-chip" />
                  </Box>
                  <Box className="admin-lenders">
                    {adminLenders?.length ? adminLenders.map((lender) => (
                      <Box className="admin-lender-row" key={lender.clerkId}>
                        <Box className="admin-lender-info">
                          <Box className="admin-lender-avatar" aria-hidden="true">
                            {lender.displayName.slice(0, 1).toUpperCase()}
                          </Box>
                          <Box>
                            <Typography className="admin-lender-name">{lender.displayName}</Typography>
                            <Typography className="admin-lender-caption">Community member</Typography>
                          </Box>
                        </Box>
                        <FormControlLabel
                          className="admin-trusted-control"
                          control={
                            <Checkbox
                              checked={lender.trustedLender}
                              onChange={(event) => void perform(
                                () => setTrusted({ clerkId: lender.clerkId, trusted: event.target.checked }),
                                `${lender.displayName} trust status updated.`,
                              )}
                            />
                          }
                          label="Trusted"
                        />
                      </Box>
                    )) : (
                      <Box className="admin-empty">Member profiles will appear here as people join.</Box>
                    )}
                  </Box>
                </Box>

                <Box className="admin-section admin-loans-section">
                  <Box className="admin-section-heading">
                    <Box>
                      <Typography component="h3" className="admin-section-title">All loans</Typography>
                      <Typography className="admin-section-caption">Recent activity across the neighborhood</Typography>
                    </Box>
                    <Chip size="small" label={adminLoans?.length ?? "…"} className="admin-count-chip" />
                  </Box>
                  <Box className="admin-loan-list">
                    {adminLoans?.length ? adminLoans.map((loan) => (
                      <Box className="admin-loan-row" key={loan.id}>
                        <Box className="admin-loan-item">
                          <Box className="admin-loan-icon"><HandshakeOutlinedIcon /></Box>
                          <Box className="admin-loan-description">
                            <Typography className="admin-loan-tool">{loan.toolName}</Typography>
                            <Typography className="admin-loan-people">
                              {loan.borrowerName}<span aria-hidden="true">→</span>{loan.lenderName}
                            </Typography>
                          </Box>
                        </Box>
                        <Chip
                          label={loan.status}
                          size="small"
                          className={`status-chip status-chip--${loan.status}`}
                        />
                        <Box className="admin-loan-due">
                          <Typography className="admin-loan-due-label">Due date</Typography>
                          <Typography className="admin-loan-due-value">{dateLabel(loan.dueAt)}</Typography>
                        </Box>
                      </Box>
                    )) : (
                      <Box className="admin-empty">Loan requests will appear here when neighbors start borrowing.</Box>
                    )}
                  </Box>
                </Box>
              </Box>
            </Box>
          )}
        </Box>
      </Container>
      <Footer />
      <ToolFormDialog
        open={toolDialogOpen}
        initialTool={editingTool}
        onClose={() => setToolDialogOpen(false)}
        onSave={saveTool}
      />
      <RequestDialog tool={requestTool} onClose={() => setRequestTool(null)} onRequest={requestBorrow} />
      <Snackbar open={Boolean(notice)} autoHideDuration={4000} onClose={() => setNotice("")}>
        <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>
      </Snackbar>
      <Snackbar open={Boolean(error)} autoHideDuration={7000} onClose={() => setError("")}>
        <Alert severity="error" onClose={() => setError("")}>{error}</Alert>
      </Snackbar>
    </Box>
  );
}

function LoanList({
  loans,
  empty,
  onChange,
  busyLoanId,
}: {
  loans: LoanItem[];
  empty: string;
  onChange: (loan: LoanItem, status: "approved" | "declined" | "returned") => void;
  busyLoanId: string | null;
}) {
  if (!loans.length) return <EmptyState title="All caught up." detail={empty} />;
  return (
    <Stack spacing={1.5} className="loan-list">
      {loans.map((loan) => (
        <Box className="loan-row" key={loan.id}>
          <Box className="loan-row__main">
            <Box className="loan-row__title">
              <Typography className="loan-row__tool">{loan.toolName}</Typography>
              <Chip label={loan.status} size="small" className={`status-chip status-chip--${loan.status}`} />
            </Box>
            <Typography className="loan-row__meta">
              {loan.isBorrower ? `Lender: ${loan.lenderName}` : `Requested by: ${loan.borrowerName}`}
              {" · "}{dateLabel(loan.startAt)} – {dateLabel(loan.dueAt)}
            </Typography>
            {loan.events[0] && <Typography className={`loan-row__activity ${loan.events[0].status === "failed" ? "loan-row__activity--error" : ""}`}>{activityLabel(loan.events[0])}</Typography>}
          </Box>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
            {!loan.isBorrower && loan.status === "pending" && (
              <>
                <Button size="small" variant="contained" disabled={busyLoanId === loan.id} onClick={() => onChange(loan, "approved")}>Approve</Button>
                <Button size="small" color="inherit" disabled={busyLoanId === loan.id} onClick={() => onChange(loan, "declined")}>Decline</Button>
              </>
            )}
            {loan.status === "approved" && (
              <Button size="small" variant="outlined" disabled={busyLoanId === loan.id} onClick={() => onChange(loan, "returned")}>Mark returned</Button>
            )}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: () => void }) {
  return (
    <Box className="empty-panel">
      <Typography className="empty-panel__title">{title}</Typography>
      <Typography>{detail}</Typography>
      {action && <Button onClick={action} sx={{ mt: 2, color: designTokens.colors.green }}>Add a tool</Button>}
    </Box>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <Container maxWidth="lg" className="footer__inner">
        <span>© 2026 LendLoop</span>
        <span>Borrowed nearby, returned with a little gratitude.</span>
      </Container>
    </footer>
  );
}
