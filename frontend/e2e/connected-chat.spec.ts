import { expect, test } from "@playwright/test";

test("connected chat retrieves real PostgreSQL evidence and reports actual graph trace", async ({
  page,
}, info) => {
  await page.goto("/chat");
  const responding = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/resolve/support") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "VPN", exact: true }).click();
  const response = await responding;
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.trace).toEqual(["Intake", "Knowledge"]);
  expect(body.mode).toBe("extractive");
  expect(
    body.sources.some(
      (hit: { documentId: string }) => hit.documentId === "kb-vpn-disconnect",
    ),
  ).toBe(true);
  await expect(
    page.getByRole("region", { name: "Retrieved sources" }),
  ).toContainText("synthetic://knowledge/");
  await expect(
    page.getByRole("region", { name: "Retrieved sources" }),
  ).toContainText("cosine distance");
  await expect(page.locator(".assistant-name")).toContainText(
    "no LLM generation",
  );
  if (info.project.name === "mobile")
    await page.getByRole("button", { name: "Show agent activity" }).click();
  const panel =
    info.project.name === "mobile"
      ? page.getByRole("dialog", { name: "Agent activity" })
      : page.locator(".agent-desktop");
  await expect(panel.locator('[data-executed="true"]')).toHaveCount(2);
  await expect(panel).toContainText("Executed: Intake → Knowledge");
  await expect(panel.locator(".agent-row").nth(2)).toHaveAttribute(
    "data-executed",
    "false",
  );
  if (info.project.name === "mobile") await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `screenshots/${info.project.name}-connected-chat.png`,
    fullPage: true,
  });
  await page
    .getByRole("region", { name: "Retrieved sources" })
    .getByRole("link")
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Source: synthetic://knowledge/",
  );
});

test("chat creates MCP tickets and leaves escalations pending", async ({
  page,
}, info) => {
  await page.goto("/chat");
  const count = async () =>
    (await (await page.request.get("/api/resolve/dashboard/metrics")).json())
      .totalTickets as number;
  const start = await count();
  const ticketWrites: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith("/api/resolve/tickets")
    )
      ticketWrites.push(request.url());
  });
  const input = page.getByLabel("Describe your IT issue");
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/resolve/support") &&
      r.request().method() === "POST",
  );
  await input.fill("Create a ticket for VPN");
  await page.getByRole("button", { name: "Send message" }).click();
  const card = page.getByRole("region", { name: "Ticket created through MCP" });
  const { ticket, handoff } = await (await response).json();
  expect(ticket.id).toBe(handoff.result.ticket_id);
  for (const field of [
    ticket.id,
    ticket.title,
    ticket.team,
    ticket.priority,
    ticket.status,
  ])
    await expect(card).toContainText(field);
  await expect(page.locator(".support-metadata").first()).toContainText(
    "Intake → Workflow → MCP",
  );
  await expect(card.getByRole("link", { name: "View ticket" })).toHaveAttribute(
    "href",
    `/tickets?ticket=${encodeURIComponent(ticket.id)}`,
  );
  // Other projects share this database, so only require growth.
  expect(await count()).toBeGreaterThan(start);
  const before = { totalTickets: await count() };
  await input.fill("I received a suspicious phishing email");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByText("Human review pending", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".support-metadata").last()).toContainText(
    "Intake → Escalation",
  );
  expect(ticketWrites).toHaveLength(0);
  const after = await (
    await page.request.get("/api/resolve/dashboard/metrics")
  ).json();
  expect(after.totalTickets).toBe(before.totalTickets);
  if (info.project.name === "mobile")
    await page.getByRole("button", { name: "Show agent activity" }).click();
  const panel =
    info.project.name === "mobile"
      ? page.getByRole("dialog", { name: "Agent activity" })
      : page.locator(".agent-desktop");
  await expect(panel.locator('[data-executed="true"]')).toHaveCount(2);
  await expect(panel.locator(".agent-row").nth(1)).toHaveAttribute(
    "data-executed",
    "false",
  );
  if (info.project.name === "mobile") await page.keyboard.press("Escape");
  await page
    .locator(".support-handoff")
    .last()
    .getByRole("button", { name: "Create a database ticket", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "This saves a ticket in PostgreSQL",
  );
  expect(ticketWrites).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await card.getByRole("link", { name: "View ticket" }).click();
  const detail = page.getByRole("dialog");
  await expect(detail).toContainText(ticket.id);
  await page.reload();
  await expect(detail).toContainText(ticket.id);
  await expect(detail).toContainText(ticket.title);
});

test("waiting, unavailable agents and retry never fabricate replies or progress", async ({
  page,
}) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/resolve/support", async (route) => {
    await gate;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { message: "Agent endpoint unavailable", fields: {} },
      }),
    });
  });
  await page.goto("/chat");
  await page.getByRole("button", { name: "VPN", exact: true }).click();
  await expect(
    page.getByText("Waiting for support response…", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send message" }),
  ).toBeDisabled();
  await expect(
    page.locator('.agent-desktop [data-executed="true"]'),
  ).toHaveCount(0);
  release();
  await expect(page.locator(".support-error")).toContainText(
    "Agent endpoint unavailable",
  );
  await expect(page.getByLabel("Describe your IT issue")).toHaveValue(
    "My VPN keeps disconnecting",
  );
  await expect(page.locator(".assistant-message")).toHaveCount(0);
  await page.unroute("**/api/resolve/support");
  await page
    .getByRole("button", { name: "Retry request", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Retrieved sources" }),
  ).toBeVisible();
  await expect(page.locator(".user-message")).toHaveCount(1);
  await page
    .getByRole("button", { name: "New conversation", exact: true })
    .click();
  await page.getByRole("button", { name: "Start fresh", exact: true }).click();
  await expect(page.locator(".assistant-message")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "How can we help you today?" }),
  ).toBeVisible();
});
