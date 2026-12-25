# ShipOptima — Dynamic Carrier & SLA Breach Risk Optimizer

[![CI](https://github.com/aryan740/ship-optima/actions/workflows/ci.yml/badge.svg)](https://github.com/aryan740/ship-optima/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-1d4ed8)](https://aryan740.github.io/ship-optima/)

A modular logistics decision-support workbench calibrated for Indian freight corridors departing the **Delhi NCR hub**. It models the trade-off between upfront carrier freight fees and contractual SLA breach penalties, visualizes active lanes on an accurate **36-state India map**, and lets dispatchers stress-test scenarios interactively.

**Live site:** https://aryan740.github.io/ship-optima/

![ShipOptima interactive demo — 36-state India corridor map, Monsoon Surge scenario preset, penalty breakeven chart, and dark mode](assets/shipoptima-demo.gif)

---

## Core Optimization Model

For each waybill and carrier tier $c \in \{\text{Surface Eco}, \text{Express Road}, \text{Air Priority}\}$:

$$
\text{Total Cost}_c = \underbrace{(r^{\text{kg}}_c \cdot W_{\text{billable}} + r^{\text{km}}_c \cdot d)}_{\text{Freight Fee}} + \underbrace{\text{Penalty}_c}_{\text{Expected SLA Breach Risk}}
$$

- **IATA Volumetric Billing:** $W_{\text{billable}} = \max\!\left(W_{\text{dead}},\ \dfrac{L \times W \times H}{5000}\right)$
- **Late Penalty Term:** if transit time exceeds target SLA, $\text{hoursLate} \times \text{penaltyPerHour}$; otherwise $\min(1,\ P_{\text{delay}} \times m_{\text{weather}}) \times \text{penaltyPerHour} \times 0.5$.
- **Capacity-Constrained Rerouting:** assigns shipments in ranked order while honoring per-carrier slot limits (`20` Surface, `10` Express, `6` Air), flagging rerouted lanes automatically.

---

## Key Features

- **Accurate 36-State India Corridor Map (`d3-geo` + TopoJSON):** Uses pruned state/UT boundaries (including Jammu & Kashmir, Ladakh, Arunachal Pradesh, Gujarat, and the islands) projected with `geoMercator`. Renders animated flowing arcs color-coded by carrier, breach rings on late lanes, state hover labels, tooltips, and click-to-inspect.
- **Penalty Sensitivity & Breakeven Curve:** Interactive SVG chart inside each shipment drawer plotting total expense across `₹150–₹2,000/hr`, highlighting exact crossover points where the optimal carrier switches. Clicking any point updates the global penalty slider live.
- **Real Road Routing with Fallback:** Custom shipment scheduling combines debounced **OpenStreetMap Nominatim** autocomplete with **OSRM** driving-distance lookup, falling back automatically to a `1.25×` Haversine road estimate if offline or timed out.
- **Operational Controls:** One-click scenario presets (*Clear Day*, *Monsoon Surge*, *Festival Peak*, *Cost Freeze*), allocation rule switcher (*Balanced*, *Strict SLA*, *Min Fee*), manual carrier overrides, sortable manifest columns, sliding-pill filters, undoable waybill removal, Light/Dark/Auto theme persistence, and ERP-ready CSV export.
- **Automated Tests & CI:** Pure engine logic verified with **Vitest** and built/tested via **GitHub Actions** on every push and pull request.

---

## Carrier Specifications

| Carrier Tier | Speed | Base Rate | Distance Rate | Base Delay Prob | Slot Cap |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Surface Eco Trucking | 35 km/h | ₹8 / kg | ₹1.5 / km | 20% | 20 |
| Express Road Shipping | 65 km/h | ₹18 / kg | ₹3.2 / km | 8% | 10 |
| Air Priority Express | 450 km/h | ₹50 / kg | ₹6.5 / km | 2% | 6 |

---

## Project Structure

```text
ship-optima/
├── .github/workflows/ci.yml        # Automated test & production build CI
├── src/
│   ├── data/
│   │   ├── carriers.js             # Hub config, carrier rates, presets, Haversine helpers
│   │   └── india-states.topo.json  # Pruned 36-state/UT India TopoJSON (45 KB)
│   ├── engine/
│   │   ├── optimizer.js            # Cost model, rerouting, breakeven solver, CSV export
│   │   └── routing.js              # OSRM driving distance client + Haversine fallback
│   ├── components/
│   │   ├── AnimatedNumber.jsx      # Smooth requestAnimationFrame KPI count-up
│   │   ├── ControlRail.jsx         # Scenario presets, strategy switch, sliders, slot load
│   │   ├── DispatchTable.jsx       # Sortable manifest, sliding filter pill, clear filters
│   │   ├── IndiaCorridorMap.jsx    # d3-geo Mercator map with flowing route arcs
│   │   ├── NewShipmentModal.jsx    # Nominatim autocomplete, OSRM routing, live quote
│   │   ├── SensitivityChart.jsx    # Interactive penalty breakeven crossover SVG chart
│   │   └── ShipmentDrawer.jsx      # Breakdown drawer, stacked cost bars, manual override
│   ├── App.jsx                     # State orchestration, localStorage, undo delete toast
│   ├── index.css                   # Light/Dark CSS tokens, sliders, motion keyframes
│   └── main.jsx
└── tests/
    └── optimizer.test.js           # Vitest unit suite for math, rerouting, overrides, curve
```

---

## Local Development

```bash
git clone https://github.com/aryan740/ship-optima.git
cd ship-optima
npm install

npm run dev       # start local dev server
npm test          # run Vitest unit tests
npm run build     # production bundle to dist/
npm run deploy    # publish dist/ to gh-pages
```

---

## Limitations & Production Roadmap

This repository is a client-side decision-support demo persisted in `localStorage`. Moving it into live warehouse operations would add:
- PostgreSQL/Supabase backend with authenticated multi-hub accounts and dispatch audit logs
- Live carrier rate-card APIs (Delhivery / BlueDart / Shiprocket) replacing static tier constants
- Real-time weather & corridor congestion feeds driving delay probabilities automatically

---

## Data Attribution

- India state & UT boundaries: [`udit-001/india-maps-data`](https://github.com/udit-001/india-maps-data)
- Geocoding & driving distance: OpenStreetMap Nominatim & OSRM public APIs
