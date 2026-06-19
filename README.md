# Autotrader Car Info Copier

Firefox extension that adds a sidebar to [Autotrader UK](https://www.autotrader.co.uk) car detail pages. View a structured summary of any listing, copy all details to your clipboard with one click, or collect cars into custom lists for batch copying later.

## Features

- **Car summary table** — title, price, year, mileage, fuel, gearbox, engine, CO₂, insurance group, tax, and more
- **COPY ALL DETAILS** — copies every field as labelled text
- **Quick-add lists** — one-click pill buttons to save the current car to any list
- **My Lists** — manage named lists, view saved cars, copy entire lists in numbered format, rename/delete
- **Lazy-load detection** — catches late-rendered running-costs data (CO₂, insurance, tax)
- **SPA-aware** — works across React navigation without page reloads
- **Collapsible panel** — slide it mostly off-screen when not needed

## Install

1. Clone or download this repository
2. In Firefox, go to `about:debugging#/runtime/this-firefox`
3. Click **Load Temporary Add-on…**
4. Select `manifest.json`

For permanent install, zip the folder and submit to [addons.mozilla.org](https://addons.mozilla.org).

## How to use

- Navigate to any `autotrader.co.uk/car-details/…` page — the panel appears on the right
- Click **COPY ALL DETAILS** to copy the current car's info
- Click an existing list chip to add the car, or type a new list name and press **+**
- Click **My Lists** to manage your collections — expand a list to see cars, use the action buttons to copy, rename, or delete

## License

MIT — see [LICENSE](LICENSE)
