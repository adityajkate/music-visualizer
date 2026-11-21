import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, test } from "vitest"
import { MusicVisualizer } from "../components/music-visualizer"

test("an agent can find and control visualizer settings", async () => {
  const agent = createAgent()
  render(<MusicVisualizer />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")

  for (const entry of components) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no accessible name`
    ).toBeTruthy()
  }

  const labels = components.map((entry) => entry.label)
  for (const expected of [
    "Volume",
    "Sensitivity",
    "Smoothing",
    "Bar Count",
    "Play or pause audio",
    "Mute audio",
    "Toggle color theme",
    "Neon Glow",
    "Mirror Spectrum",
    "Peak Hold",
  ]) {
    expect(labels, `${expected} is missing from the snapshot`).toContain(expected)
  }

  const result = await agent.act({
    steps: [
      { ref: "Volume", action: "setValue", args: [85] },
      { ref: "Sensitivity", action: "setValue", args: [65] },
      { ref: "Neon Glow", action: "setChecked", args: [false] },
    ],
  })

  expect(result.ok, result.error?.message).toBe(true)
})

test("keyboard and click interactions toggle playback and change settings", async () => {
  const user = userEvent.setup()
  render(<MusicVisualizer />)

  const playToggle = screen.getByRole("button", { name: "Play or pause audio" })
  expect(playToggle).toBeTruthy()
  expect(playToggle.getAttribute("aria-pressed")).toBe("false")

  await user.click(playToggle)
  expect(playToggle.getAttribute("aria-pressed")).toBe("true")

  const muteToggle = screen.getByRole("button", { name: "Mute audio" })
  expect(muteToggle).toBeTruthy()
  expect(muteToggle.getAttribute("aria-pressed")).toBe("false")
  await user.click(muteToggle)
  expect(muteToggle.getAttribute("aria-pressed")).toBe("true")

  const themeToggle = screen.getByRole("button", { name: "Toggle color theme" })
  expect(themeToggle).toBeTruthy()
  const initialTheme = document.documentElement.getAttribute("data-theme")
  await user.click(themeToggle)
  expect(document.documentElement.getAttribute("data-theme")).not.toBe(initialTheme)

  const tabs = screen.getAllByRole("tab")
  expect(tabs.length).toBe(3)
  expect(
    screen.getByRole("tab", { name: "Spectrum Bars" }).getAttribute("aria-selected")
  ).toBe("true")

  await user.click(screen.getByRole("tab", { name: "Circular" }))
  expect(
    screen.getByRole("tab", { name: "Circular" }).getAttribute("aria-selected")
  ).toBe("true")

  const footerLink = screen.getByRole("link", { name: "made by Aditya ;)" })
  expect(footerLink).toBeTruthy()
  expect(footerLink.getAttribute("href")).toBe("https://github.com/adityajkate")
})
