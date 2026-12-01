import { expect, test } from "@playwright/test";

test("all pages render without runtime errors or page overflow", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const route of [
    "/",
    "/chat",
    "/tickets",
    "/knowledge",
    "/status",
    "/settings",
  ]) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Loading your local preferences…")).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `screenshots/${info.project.name}-${route === "/" ? "overview" : route.slice(1)}.png`,
      fullPage: true,
    });
  }
  expect(errors).toEqual([]);
});

test("chat guides, references, workflow preview, escalation and persistence", async ({
  page,
}, info) => {
  await page.goto("/chat");
  await page.getByRole("button", { name: "VPN", exact: true }).click();
  await expect(page.getByText("Understanding your issue…")).toBeVisible();
  await expect(page.getByText("Let’s try this together")).toBeVisible();
  await expect(page.locator(".troubleshooting-card li")).toHaveCount(4);
  await page.getByRole("button", { name: "Preview demo check" }).click();
  await expect(page.getByRole("dialog")).toContainText("No network requests");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("link", { name: "Get your VPN connection back on track" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Sample guide");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/chat");
  await page.getByRole("button", { name: "Still need help" }).click();
  await expect(
    page.getByText("No IT team was contacted.", { exact: false }),
  ).toBeVisible();
  await page.screenshot({
    path: `screenshots/${info.project.name}-chat-guidance.png`,
    fullPage: true,
  });
  await page.getByRole("link", { name: "IT-1049", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Escalated");
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("IT-1049");
});

test("create a ticket, combine filters, open details and clear no-result search", async ({
  page,
}) => {
  await page.goto("/tickets");
  await page.getByRole("button", { name: "New ticket", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Issue title").fill("New laptop monitor issue");
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("My external monitor is not detected.");
  await dialog
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("Hardware");
  await dialog
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("High");
  await page.getByRole("button", { name: "Create demo ticket" }).click();
  await page.getByLabel("Search tickets", { exact: true }).fill("new laptop");
  await page.getByLabel("Ticket category").selectOption("Hardware");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page
    .getByRole("button", { name: "IT-1049 New laptop monitor issue" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Endpoint Services");
  await page.keyboard.press("Escape");
  await page
    .getByLabel("Search tickets", { exact: true })
    .fill("nothing matches this");
  await expect(page.getByText("No tickets found")).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .first()
    .click();
  await expect(page.locator("tbody tr")).toHaveCount(11);
});

test("navigation, knowledge search, article feedback, and settings save", async ({
  page,
}, info) => {
  await page.goto("/");
  if (info.project.name === "mobile")
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.locator('nav a[href="/knowledge"]:visible').click();
  await page.getByLabel("Search articles", { exact: true }).fill("Outlook");
  await expect(page.locator(".article-card")).toHaveCount(1);
  await page.locator(".article-card").click();
  await page.getByRole("button", { name: "This was helpful" }).click();
  await expect(
    page.getByRole("button", { name: "Thanks for your feedback" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.goto("/settings");
  await page.getByLabel("Display name").fill("Sam Taylor");
  await page.getByLabel("Compact ticket tables").check();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Sam Taylor");
  await expect(page.getByLabel("Compact ticket tables")).toBeChecked();
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await page
    .getByRole("button", { name: "Reset demo data", exact: true })
    .click();
  await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
});

test("chat feedback, new conversation, mobile agent panel, and status controls", async ({
  page,
}, info) => {
  await page.goto("/chat");
  await page
    .getByLabel("Describe your IT issue")
    .fill("My laptop is running slowly");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByRole("button", { name: "Resolved my issue" }).click();
  await expect(
    page.getByText("Glad that helped.", { exact: false }),
  ).toBeVisible();
  if (info.project.name === "mobile") {
    await page.getByRole("button", { name: "Show agent activity" }).click();
    await expect(page.getByRole("dialog")).toContainText("Simulated agents");
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "New conversation" }).click();
  await page.getByRole("button", { name: "Start fresh" }).click();
  await expect(
    page.getByRole("heading", { name: "How can we help you today?" }),
  ).toBeVisible();
  await page.goto("/status");
  await page.getByRole("button", { name: "Refresh sample" }).click();
  await expect(page.getByText("Sample refreshed this session")).toBeVisible();
  await page
    .getByRole("button", { name: "Delayed email delivery Investigating" })
    .click();
  await expect(page.locator(".incident-detail")).toHaveCount(0);
});

test("narrow mobile layout remains usable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const route of [
    "/",
    "/chat",
    "/tickets",
    "/knowledge",
    "/status",
    "/settings",
  ]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return (
            box.width &&
            box.right > innerWidth + 1 &&
            getComputedStyle(element).position !== "fixed"
          );
        })
        .slice(0, 12)
        .map((element) => `${element.tagName}.${element.className}`),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `${route}: ${overflow.join(", ")}`,
    ).toBe(true);
  }
});

test("every navigation destination is reachable from the sidebar", async ({
  page,
}, info) => {
  await page.goto("/");
  for (const route of [
    "/chat",
    "/tickets",
    "/knowledge",
    "/status",
    "/settings",
    "/",
  ]) {
    if (info.project.name === "mobile")
      await page.getByRole("button", { name: "Open navigation" }).click();
    const scope =
      info.project.name === "mobile"
        ? page.getByRole("dialog", { name: "Navigation" })
        : page.locator(".sidebar");
    await scope.locator(`a[href="${route}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${route === "/" ? "/" : route}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("dashboard export, chart periods, notifications, workspace help and global search", async ({
  page,
}, info) => {
  await page.goto("/");
  await page
    .getByLabel("Ticket activity period")
    .selectOption("Previous 7 days");
  await expect(page.locator(".bar-chart")).toHaveAttribute(
    "aria-label",
    /Previous 7 days/,
  );
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export tickets" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("resolve-demo-tickets.json");
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await expect(page.locator(".notifications")).toContainText(
    "Sample workspace notifications",
  );
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.locator(".notification-button > span")).toHaveCount(0);
  if (info.project.name === "mobile")
    await page.getByRole("button", { name: "Open navigation" }).click();
  const scope =
    info.project.name === "mobile"
      ? page.getByRole("dialog", { name: "Navigation" })
      : page.locator(".sidebar");
  await scope
    .getByRole("button", { name: "W Workspace Capstone team" })
    .click();
  await expect(scope.locator(".workspace-popover")).toContainText(
    "One demo workspace",
  );
  await scope.getByRole("button", { name: "Help & resources" }).click();
  await expect(page.getByRole("dialog")).toContainText("No real accounts");
  await page
    .getByRole("dialog")
    .getByRole("link", { name: /Browse the knowledge base/ })
    .click();
  if (info.project.name === "desktop") {
    await page
      .getByRole("textbox", { name: "Search knowledge base", exact: true })
      .fill("VPN");
    await page
      .getByRole("textbox", { name: "Search knowledge base", exact: true })
      .press("Enter");
    await expect(
      page.getByRole("searchbox", { name: "Search articles", exact: true }),
    ).toHaveValue("VPN");
    await expect(page.locator(".article-card:visible")).toHaveCount(1);
  }
});
