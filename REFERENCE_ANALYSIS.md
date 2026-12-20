# Reference Design Analysis — Kongu Engineering CampusBus

## Primary Visual Reference
- **Reference Screenshot:** User-provided screenshot of the **Choose Your Role** interface (`media_1797442960012_9f408f09.png`).
- **Reference URLs:** `https://mycampusbus.vercel.app/`, `/choose-role`, `/demo/student`, `/demo/driver`, `/demo/admin`.
- **Note on Live Demo Inspection:** Live browser DevTools remote debugging (`chrome://inspect/#remote-debugging`) was not active on the workstation during build, so all layout, palette, typography, spacing, and card specifications on the homepage were matched directly from the supplied screenshot, while the Student, Driver, and Admin dashboards were implemented using the exact Neo-Brutalist design system and complete functional requirements.

## Observed Visual System & Tokens
1. **Canvas & Surface Colors:**
   - Light page background: `#FAFBF1` (warm cream)
   - Dark page background: `#141414` with `#1F1F1F` cards and `#FAFBF1` text
   - Primary action / highlight yellow: `#FFDF00`
   - Student role pastel blue: `#A2DCF3`
   - Driver role pastel green: `#B9EFA5`
   - Admin role pastel pink: `#FFA1AD`
   - Primary border & shadow ink: `#111111`
2. **Neo-Brutalist Geometry:**
   - Thick `3px solid #111111` borders
   - Crisp offset box shadows (`6px 8px 0 #111111` on cards, `4px 5px 0 #111111` on buttons, `3px 4px 0 #111111` on tilted badges)
   - Physical press effect on hover/active (`translate(2px, 2px)` with reduced shadow)
   - Border radius `12px` on cards and `8px` on buttons
3. **Typography & Playful Accents:**
   - `Bricolage Grotesque` & `Space Grotesk` heavy display headings (`-0.03em` letter spacing)
   - Tilted `LOGIN / SIGNUP` pink badge (`-rotate-2`) with black border/shadow and 3 hand-drawn radial spark lines
   - Slightly angled yellow highlight block (`-rotate-1`) behind **Choose Your Role**
   - Original cartoon SVG illustrations for Student (backpack & yellow jacket), Driver (yellow cap, tie & steering wheel), and Admin (round glasses, yellow sweater & silver laptop)
4. **Homepage Adaptations for KEC:**
   - Dedicated exclusively to **Kongu Engineering College (KEC), Perundurai, Erode**.
   - Replaced generic branding with `Kongu Engineering CampusBus`.
   - Opened directly at `/` on the role selection view and omitted the screenshot's `Back to Home` link on `/`.
