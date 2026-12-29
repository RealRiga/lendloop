"use client";

import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import Link from "next/link";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import FavoriteBorderRoundedIcon from "@mui/icons-material/FavoriteBorderRounded";
import HandshakeOutlinedIcon from "@mui/icons-material/HandshakeOutlined";
import { Box, Button, Container, Stack, Typography } from "@mui/material";
import { ToolCard, type ToolCardData } from "./ToolCard";

const sampleTools: ToolCardData[] = [
  { id: "drill", name: "Cordless drill", category: "Power tools" },
  { id: "pruner", name: "Garden pruner set", category: "Garden" },
  { id: "tent", name: "2-person tent", category: "Camping" },
];

export function DemoLanding() {
  return (
    <Box className="app-shell">
      <header className="topbar">
        <Container maxWidth="lg" className="topbar__inner">
          <Link className="brand" href="/" aria-label="LendLoop home">
            <span className="brand__mark"><HandshakeOutlinedIcon /></span>
            <span>LendLoop</span>
          </Link>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <span className="topbar__note">A little more sharing, right around the corner.</span>
            <Button className="button-dark" href="/sign-in" endIcon={<ArrowForwardRoundedIcon />}>
              Sign in
            </Button>
          </Stack>
        </Container>
      </header>

      <main>
        <Container maxWidth="lg">
          <section className="hero">
            <Box className="hero__copy">
              <div className="eyebrow"><span className="eyebrow__dot" /> NEIGHBORHOOD TOOL LIBRARY</div>
              <Typography component="h1" className="hero__title">
                Good things are<br />better <em>shared.</em>
              </Typography>
              <Typography className="hero__description">
                Borrow what you need. Lend what you don’t. Meet the people just around the corner.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} className="hero__actions">
                <Button className="button-dark button-large" href="/sign-in" endIcon={<ArrowForwardRoundedIcon />}>
                  Sign in to lend or borrow
                </Button>
                <Button className="button-light button-large" href="#community-shelf">
                  Explore the shelf
                </Button>
              </Stack>
              <Box className="hero__trust">
                <Box className="avatar-stack" aria-hidden="true">
                  <span>M</span><span>J</span><span>A</span><span>+</span>
                </Box>
                <Typography>Neighbors helping neighbors, one tool at a time</Typography>
              </Box>
            </Box>
            <Box className="hero-art" aria-label="Illustration of shared community tools">
              <div className="hero-art__sun" />
              <div className="hero-art__arch">
                <div className="hero-art__shelf">
                  <span className="illustration-tool illustration-tool--drill" />
                  <span className="illustration-tool illustration-tool--plant" />
                  <span className="illustration-tool illustration-tool--bucket" />
                </div>
                <div className="hero-art__base" />
              </div>
              <div className="hero-note"><FavoriteBorderRoundedIcon /> shared with care</div>
              <div className="hero-spark"><AutoAwesomeOutlinedIcon /></div>
            </Box>
          </section>

          <section className="shelf-section" id="community-shelf">
            <Box className="section-heading">
              <Box>
                <div className="eyebrow">THE COMMUNITY SHELF</div>
                <Typography component="h2" className="section-title">A few things nearby</Typography>
                <Typography className="section-subtitle">
                  A peek at what neighbors are happy to share.
                </Typography>
              </Box>
              <Button href="/sign-in" className="text-link" endIcon={<ArrowForwardRoundedIcon />}>
                See everything
              </Button>
            </Box>
            <Box className="tool-grid">
              {sampleTools.map((tool) => <ToolCard key={tool.id} tool={tool} publicOnly />)}
            </Box>
            <Typography className="preview-notice">
              Preview shelf · connect Clerk and Convex to load the live neighborhood listings.
            </Typography>
          </section>
          <section className="closing-strip">
            <span>Borrowed nearby, returned with a little gratitude.</span>
            <span className="closing-strip__spark">✳</span>
          </section>
        </Container>
      </main>
      <footer className="footer">
        <Container maxWidth="lg" className="footer__inner">
          <span>© 2026 LendLoop</span><span>Built for sharing well.</span>
        </Container>
      </footer>
    </Box>
  );
}
