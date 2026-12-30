import {labs} from './lab-directory.js';
import {atlasIndex} from './guide-atlas-index.js';
// Title, introduction, then one translation per source paragraph. Derived entries share their parent body.
export const handbook = {
  ...Object.fromEntries(labs.map(t=>[t.id,t.en])),
  ...Object.fromEntries(atlasIndex.map(t=>[t.id,t.en])),
  engineering:['Manufacturing and service','Choose a part, follow it from blank to assembly and change one operation. How do dimensions and service conditions affect the outcome?','Keep alternative runs and compare them in the workpiece record. These lessons cannot certify machinery or marine safety.'],
  dossier:['Workpiece records and reports','Trace a specimen through its origins, operations and material states. Keep alternative runs and record evidence for and against each hypothesis.','Detached specimens add no mass to the bench. Only confirmed compatible operations reach the original. Identify measurement conditions and errors before exporting.'],
  discover: ["Start with one degree","Open the phase map, select Eutectoid and step down 1 °C. Count the phases. Where is pearlite?","Back at the bench, select steel with the arrow keys and press E for heat treatment. Hover and press i or long press for help. Esc goes back one level."],
  praxis: ["Materials laboratory","Inspect the baseline, make a prediction and vary one condition. Repeat from the same initial state.","Trials leave the bench untouched. Press E on the bench to compare your own specimens."],
  measurement: ["Instruments and readings","Set zero before loading. Repeat contact and compare the spread of readings.","The reference is ideal and errors are synthetic and repeatable. Industrial inspection also requires calibration, temperature, force and part geometry."],
  fits: ["Limits and fits","Place both size zones on one zero line. Can every shaft slip into every hole?","Limits use worst-case combinations. Parts are coaxial, round and rigid. Radial differences are magnified."],
  geometry: ["Geometry and roughness","Compare the sampled feature with its ideal profile and look for the first point outside the zone.","The zones apply to specified synthetic features and finite samples. Real acceptance requires datum, filtering, extraction and evaluation rules."],
  precision: ["Precision workshop","Choose a process and an inspection plan. Reuse the seed to compare costs per successful assembly.","Scatter, time and cost are explicit teaching assumptions. Compare the effect of false acceptance and rejection."],
  "notebook": [
    "Specimen comparisons and records",
    "Press E on the bench or on a separate specimen and choose Compare specimens. Progress pauses while the comparison is open and resumes on exit.",
    "Save a snapshot of one specimen, exit and process it. Compare the current piece with its ◆ snapshot. These frozen records add no mass to the bench. Keep up to eight.",
    "Compare cooling paths at equal carbon content or different compositions after the same treatment. The solid A and dashed B curves start at their respective first retained steps. Midplane sections track material coordinates and project nominal deformation at the same centimetre scale. Area does not measure mass fraction.",
    "Experiment JSON carries the restorable scene, process conditions, origins and selection. The CSV separates model steps from measured seconds. Export the plot as PNG for class. Normalized enthalpy is a sandbox ledger quantity. Relative resistance and supplier data have different evidence levels."
  ],
  "craft": [
    "Processing and open experiments",
    "Press E over empty bench space and open Experiments to add a set. Press E on one specimen and choose Processing.",
    "Vary one condition at a time. Compare equal-sized pieces under the same relative effort. Rolling reduces thickness and increases length. Choose a position for local forging. Straightening progressively removes curvature. Trimming separates a transverse offcut and keeps it. Tool heating and chip formation are outside the model.",
    "Work the stock after heating or at room temperature. Cold work increases indentation resistance. Recovery reduces current cold work while preserving history. After sufficient cold work, annealing introduces a new illustrative grain family at peak temperature. Normalizing uses faster cooling and finer grains. Both preserve the deformed shape.",
    "Use pure iron, copper, aluminium or binary teaching steels up to 1 wt% C. Normalizing covers 0.08 to 1 wt% C. Quench and subsequent temper cycles cover 0.40 to 0.50 wt% C. Quenching can retain supersaturated carbon. Carbides can precipitate during tempering. Explore solute and particle obstacles separately in Strengthening. Their strength increments are uncalibrated.",
    "Cycle temperatures, speeds, refinement and recrystallization criteria are classroom settings. Model steps have no experimental duration. A manual thermal operation replaces the cycle. Pausing and saving preserve progress."
  ],
  "foundry": [
    "Foundry · splitting and demoulding",
    "Take a crucible and moulds from Tools in B. Divide one charge into castings you can work again.",
    "Use E → Load material on an empty vessel. Choose separate stock that fits or a fully molten charge. Finish batch heating, check for liquid, lift the crucible and select Pour into… on a settled upright mould. Obstruction releases the vessel.",
    "Gravity sets the liquid surface and charge mass sets the level. Esc stops the pour. Straighten the source to use the remainder. Flow is illustrative. Overflow stops transfer. Splash and defects are outside scope.",
    "Saves include committed transfers. Lift and select the receiver again after restoring. Inventory, reading, cancellation, a drop or leaving the tab ends the pour. Only fully liquid, idle charges can transfer.",
    "Blend fully molten Fe–C charges by mass. Specify grams in B or during pouring. Combining 150 g at 0.18 wt%C with 90 g at 0.90 wt%C gives 240 g at 0.45 wt%C. Inspect iron, carbon and origins.",
    "An ideal uniform melt conserves normalised H = m[T + 100(1 − solid fraction)]. Partial solids, unresolved regions and mixing iron with copper or aluminium are excluded. Refractory limit 1600 °C. Room-temperature density neglects shrinkage, segregation and oxidation.",
    "Slow-cool the receiver and adjust heat loss. Pure iron offers nucleation and inoculation controls. Demould fully solid stock below 100 °C. Mass and base area determine height. Below 0.1 cm, remelt and use a smaller mould.",
    "Separate receivers have distinct fields. Adding liquid preserves the receiving ID. Demoulding keeps the field and origins. Remelting ends the old grains, marks and active cold work. Source masses and processing records remain."
  ],
  "metallogenesis": [
    "Inside the material",
    "Use E → Inside the material. Drag to rotate, scroll or pinch to zoom and pick grains or phases.",
    "Grains, local structure, phase and cell views share material coordinates. Change section and depth. E or Esc restores camera and focus. B opens inventory and i explains.",
    "Melt pure iron, slow-cool and choose heat loss, nucleation mode and inoculation. Pause to see nuclei grow and meet. The curve shows undercooling, latent heat and relative size. Interfaces provide sites on six faces and inoculation adds interior sites.",
    "Bounded growth and Voronoi cells give deterministic illustrative geometry from active nuclei and solid fraction. Voxel area cannot measure volume or equilibrium mass fractions. Quench and temper follow supported histories only.",
    "Pearlite has curved ferrite and cementite lamellae. Tempering changes the schematic carbide dispersion in ferrite. Martensite laths are illustrative. Carbide identity, lattice distortion and retained austenite remain unquantified.",
    "Explore dislocations, line defects impeded by boundaries, solutes, other dislocations or particles. Current cold work differs from cumulative work. Supported ferrous stock recovers above 550 °C in model steps. Strength and strain remain uncalibrated.",
    "During heating and slow cooling of binary steel, illustrative fronts move from grain boundaries. Scrub the current generation or compare the same section at both ends. Pick a point to inspect local transformations or isolate grains, phases and interfaces. Travel has no conversion to seconds or phase fractions.",
    "Cuts inherit the parent domain. Storage, recovery and loading preserve identity. Copies record their origin under new IDs. Remelting starts another generation. Older saves initialise unknown history schematically.",
    "Rotate BCC, FCC, HCP and solid solutions. Fe₃C shows stoichiometry only. Orthorhombic coordinates are unavailable."
  ],
  "plasticity": [
    "Flattening and bending",
    "Handle, work, section and cut the shape left by tool contact.",
    "Take the platen press from Tools in B. Click solid stock to flatten it. E → Working mode offers local contact, flattening and supported bending. Flip the stock to change direction. Esc cancels before contact.",
    "Take a bending die. Use Shape and assemble → Place on bending die on a long bar or sheet. Let it settle and press the upper surface between supports. Width, span and support are checked.",
    "Tool and stock respond to their own composition, temperature, treatment and work. The softer side deforms more. Both retain history. Cold work adds resistance. Melting removes old shape changes. Effort is dimensionless.",
    "Bounded displacements preserve volume. Transverse spreading accompanies compression. Bending changes the centreline. Reference planes bend with the stock and cuts inherit parent intervals.",
    "Compare solid Cu, Al, iron and supported steels. Unknown structures stay unknown. Excess curvature, thinning or local displacement cancels the change. Discrete meshes approximate geometry. Stress, springback, cracks and load capacity are outside scope."
  ],
  "index": [
    "Materials handbook",
    "Follow a surface mark down to the atoms in a cell. Each illustration is interactive.",
    "Point at an option and press i, browse contents or search the text. Return to the bench at any time."
  ],
  "handling": [
    "Handling and moving",
    "Point and press E to lock an item. Choose an action or press i over it. On touchscreens, long-press.",
    "The pointer moves a held item. Q and R rotate on different axes. Shift reverses direction. Page Up and Page Down change height. Space releases. Try sweeping the ends of a long bar past an obstacle.",
    "Open the handle from the head menu to inspect or treat the handle. The handbook follows that part. Closing it restores focus.",
    "Open actions on empty space to supply or retrieve items. Esc backs out one level."
  ],
  "collision": [
    "After a collision",
    "Hold a hammer sideways. Which end touches first? Contact location and centre of mass affect the fall.",
    "Simplified rigid shapes detect contact. An obstructed move can release the object. Friction and impact dissipate motion until it rests.",
    "Drop the tool, then deliberately strike the same place. Only deliberate contact records an indentation. Cancel before contact to withdraw.",
    "The rigid-body approximation shows obstruction, sliding and tipping. A separate surface function represents shallow marks. Sound indicates relative contact intensity."
  ],
  "inventory": [
    "Taking stock",
    "Press B. Take two sheets of copper to compare them.",
    "Each supply creates an ID. Take a ready-made tool or assemble one. Press i for help and Esc to return.",
    "Store worked pieces in Collection. Retrieval restores parts, heat history and marks. Copies can follow separate paths.",
    "Stored items leave the physics loop. Recycle an original and its parts to make room. Undo the last recycling in this session to restore IDs and history."
  ],
  "storage": [
    "Storing and copying",
    "Store a piece to clear the bench. Its surface stays with it.",
    "Recycling removes the original and parts. Supplies and recipes remain. Undo returns a stored piece to Collection or restores a bench pose under gravity.",
    "Copy a piece, heat just one and indent both at the same place with the same tool. Each copy has its own history."
  ],
  "scene": [
    "View, time and undo",
    "Drag empty space to orbit and scroll or pinch to zoom.",
    "Time controls pause or scale heat treatment. Gravity and handling continue. Opening inventory or the handbook suspends the bench.",
    "Strike and press gestures have a separate clock. Changing thermal speed leaves contact timing independent.",
    "Undo restores the previous scene for comparison. Reset returns the starting pieces."
  ],
  "saving": [
    "Saves and recipes",
    "Save the entire bench or share a recipe for a fresh piece.",
    "A scene records items, parts, geometry, heat state and marks. Local saves belong to the site. Export JSON to move between sites.",
    "v0.2.0 and v0.2.1 keep horizontal coordinates. Geometry supplies height and orientation. Parts and marks survive. If the quench endpoint remains, tempering dose can be reconstructed.",
    "Truncated histories show legacy progress. Extra tempering builds on the saved baseline. Keep the original file to reopen it in an older version."
  ],
  "materials": [
    "Stock and carbon content",
    "Compare compositions at fixed shape and temperature.",
    "Iron and carbon are the components of the binary system. wt%C is carbon mass divided by total mass times 100.",
    "Start with pure iron or low-, medium- or high-carbon steel. Change carbon in a custom steel recipe to compare neighbours."
  ],
  "section": [
    "Sectioning and cutting",
    "Look inside first, then decide where to divide the piece.",
    "A section changes only the view. Cutting creates independent pieces with a shared origin and apportions mass.",
    "Locate a surface indentation, then inspect grains and phases. A cut is a physical split in the model.",
    "The same seed defines a 3D grain field. Moving the plane intersects different parts of those grains."
  ],
  "assembly": [
    "Shaping, assembly and replacement",
    "Make a tool from stock and inspect its parts.",
    "Select a head and handle. Their masses contribute to the assembly. Detach or replace parts to keep working them independently.",
    "A punch concentrates contact. Keep the specimen and effort fixed when comparing tools."
  ],
  "contact": [
    "Indentation, hardness and contact",
    "Compare marks using the same tool, position and effort.",
    "Smaller area increases mean pressure at equal force. The illustration combines tool mass, contact area, resistance, location and effort. Change one factor at a time.",
    "For slow-cooled steel within 0–2.14 wt%C, pearlite and proeutectoid cementite mass fractions just below 727 °C weight the response. Iron uses the ferrite endpoint. Cu and Al have separate factors. Unsupported states use a placeholder.",
    "The stored depth controls a depression. Pile-up also lifts its centre. The recorded increment is the net change at impact. Successive marks accumulate.",
    "Hardness requires a specified indenter and load. Elastic modulus describes reversible response, yield marks plastic flow and toughness concerns energy absorbed before fracture. These marks give no Brinell or Rockwell reading."
  ],
  "structures": [
    "Atoms in a unit cell",
    "Rotate the cell and count shared atoms.",
    "BCC has eight shared corners and a centre, equivalent to two atoms. FCC has face centres and corners for four atoms.",
    "HCP stacks ABAB. FCC stacks ABCABC along close-packed planes. Both ideal arrangements have twelve nearest neighbours.",
    "A nucleus begins stable growth. A grain has a broadly common orientation. A boundary separates neighbouring grains."
  ],
  "solutions": [
    "Solutions, compounds and mixtures",
    "Look at where each type of atom sits.",
    "Substitutional solutes replace host atoms. Interstitial solutes such as carbon in austenite occupy gaps. The host structure persists.",
    "Compounds have characteristic composition and structure. Orthorhombic Fe₃C has three iron atoms per carbon. Distinct phases in a mixture retain separate structures."
  ],
  "pearlite": [
    "Two lamellae in pearlite",
    "Pick a phase within one colony.",
    "α ferrite is a carbon-poor BCC solution. Carbon-rich cementite grows beside it as austenite decomposes.",
    "Ideal slow cooling of 0.76 wt%C steel can yield all pearlite just below 727 °C. Ferrite and cementite remain two separate phases."
  ],
  "ledeburite": [
    "Ledeburite from liquid",
    "At the metastable eutectic, liquid forms austenite and cementite.",
    "Cooling can produce secondary cementite. At the eutectoid the remaining austenite forms pearlite. Transformed ledeburite retains its eutectic origin.",
    "This cementite path illustrates white cast iron. Graphite formation and grey iron are outside the model."
  ],
  "phase-diagram": [
    "Following a cooling path",
    "Fe–Fe₃C · Metastable equilibrium at 1 atm. Linear approximations. Tap to sample, drag to pan, scroll or pinch to zoom.",
    "A horizontal tie line gives the two carbon contents. The mass fraction on the right is (C₀ − C₁) / (C₂ − C₁). The remainder is on the left.",
    "A eutectoid splits one solid into two. A eutectic forms two solids from liquid. A peritectic combines liquid and solid into another solid. Progress is unknown at the invariant temperature.",
    "The domain is 0–6.67 wt%C and 20–1600 °C. The dashed liquidus ends at an estimate for metastable cementite (Okamoto, Table 1). An alternative gives 1227 °C. Graphite and multicomponent alloys are excluded."
  ],
  "cooling-curves": [
    "Reading a cooling curve",
    "Check the horizontal axis and source before interpreting a plateau or a rise.",
    "Ideal pure iron cools through liquid, δ ferrite (BCC), γ austenite (FCC) and α ferrite (BCC). Latent heat produces plateaux.",
    "Near 770 °C magnetic order changes. The α lattice stays BCC.",
    "Use the solidification figure to see undercooling and recalescence. The ideal cooling curve has no time calibration."
  ],
  "solidification": [
    "The first stable crystal",
    "A liquid may cool below its equilibrium freezing point before a stable nucleus appears. This difference is undercooling.",
    "Creating an interface costs energy. Homogeneous nuclei form in the bulk. Existing surfaces may lower the barrier for heterogeneous nucleation.",
    "Latent heat offsets heat loss and can flatten the curve or briefly raise temperature. Follow the solid fraction alongside temperature.",
    "Heat removal affects activation time and count. More grains in a fixed volume give a smaller illustrative relative size N⁻¹ᐟ³.",
    "Vibration, ultrasound and electromagnetic stirring may affect flow and fragmentation. Those effects require process data and are excluded."
  ],
  "heating": [
    "Heating, austenitisation and remelting",
    "Austenite forms during heating. Carbon redistribution takes time.",
    "Initial structure, heating rate, composition and holding time affect austenitisation. An equilibrium boundary alone cannot determine actual completion.",
    "Melting completely erases solid grain orientations and active work hardening. A new field forms on cooling."
  ],
  "copper-thermal": [
    "Heating and freezing copper",
    "At about 1084.62 °C under ambient pressure, further heat can melt solid copper.",
    "Set targets below and above melting. Inspect the temperature and solid fraction on this piece.",
    "Slow cooling increases the solid fraction. Solid copper is FCC and follows its own thermal path."
  ],
  "aluminium-thermal": [
    "Heating and freezing aluminium",
    "Heat pure aluminium just above its ambient-pressure melting point of about 660.323 °C and watch the solid disappear.",
    "Move along the saved thermal curve around melting. Compare the same temperature on heating and cooling.",
    "Solid aluminium is FCC. The illustration assumes uniform temperature and a simplified heat balance."
  ],
  "iron-thermal": [
    "Heating and cooling pure iron",
    "Compare lattice transitions and melting in a section and its heat history.",
    "On heating at ambient pressure, α iron becomes γ near 912 °C and δ near 1394 °C. Both transitions occur in solid iron.",
    "Heat above about 1538 °C to melt the charge. Slow-cool to follow undercooling, nucleation and latent heat."
  ],
  "melting": [
    "Complete melting and controlled casting",
    "At zero solid fraction the charge retains its mass, composition and history.",
    "Heating keeps reference geometry. Controlled casting transfers a whole molten charge into the selected shape.",
    "After heating, choose Cast into mould. Ingot, bar and plate moulds give different heights for the same volume.",
    "The final solid disappears along with previous surface marks and cold work. New grains form as the casting freezes.",
    "Volume uses mass and room-temperature reference density. Splash, contraction, segregation and defects are omitted."
  ],
  "slow-cooling": [
    "What slow cooling leaves",
    "Give carbon time to diffuse out of austenite and compare proeutectoid products and pearlite at different compositions.",
    "At 0.45 wt%C proeutectoid ferrite forms first. The remaining austenite forms pearlite just below 727 °C.",
    "Read ideal slow-cooled constituents separately from equilibrium phases. The fractions refer to a specified temperature."
  ],
  "quenching": [
    "How steel remembers a quench",
    "Rapid cooling limits carbon redistribution. Austenite can transform by shear into martensite.",
    "Supersaturated carbon and defects change indentation response. A lath pattern illustrates the product. Retained austenite remains unknown.",
    "The sandbox requires 0.40–0.50 wt%C and a single austenite starting state. This path has no calibrated cooling rate."
  ],
  "tempering": [
    "Carbon during tempering",
    "Reheating quenched steel below austenitisation allows diffusion, precipitation and defect recovery.",
    "Temperature, holding time and composition affect precipitation and recovery. The illustration accumulates a thermal dose.",
    "Copy quenched 0.40–0.50 wt%C stock. Compare different peaks in the 350–650 °C range while keeping other settings fixed.",
    "Cool to room temperature before comparing. At higher dose the model gives less resistance to the same punch.",
    "Dose, texture and tool factors compare sandbox paths. They cannot predict hardness or prescribe an industrial cycle."
  ],
  "kinetics": [
    "Isothermal bainite · reference steel",
    "MC-2-2 is a multicomponent experimental steel. Select a measured temperature and follow transformation in experimental seconds.",
    "Composition in wt% is C 0.20, Si 1.46, Mn 0.89, Cr 1.18, Mo 0.67, Al 0.021, V 0.10, P 0.0037 and S 0.002. Austenitisation at 960 °C for 1800 s gave about 50.5 µm grains. Do not transfer these curves to binary recipes.",
    "Choose a measured point at 425–530 °C or the 540 °C control and a playback speed. Hold, pause, resume or end. Saved experimental seconds are independent of frame time, speed and the sandbox clock.",
    "Reported fractions describe austenite decomposition by a dilatometric lever rule. Bainite equals total transformation and martensite is zero in these records. Retained austenite was not measured separately. Seeded 3D patterns are illustrative.",
    "Whole-curve holdouts for JMAK interpolation and a global sigmoid gave MAE about 0.03 at 425/450 °C, 0.054 at 475 °C (limit 0.05), and 0.07–0.17 at 500–530 °C. Measurements are sparse across the steep change. F1/F2 ODEs also failed at 475 °C (0.058). The one-use CCT test gave 0.094–0.118 and overpredicted plateaux at 1.000. See tools/kinetics-research/. Only measured curves are replayed, without extrapolation or cross-temperature interpolation.",
    "No transformation was observed during about three hours at 540 °C under these conditions. CCT records at 1.0 and 0.5 °C/s start near 519 °C and show fB = f, fM = 0. Data and paper use CC BY 4.0. Density 7.8 g/cm³ is an estimate."
  ],
  "strengthening": [
    "Why deformation gets harder",
    "Dislocations are line defects that move along slip planes. Several mechanisms impede them.",
    "Fine grains shorten the distance to a boundary. Solutes distort the lattice. Cold work adds interactions between dislocations.",
    "Second-phase particles impede glide. Size, spacing and interaction mechanisms matter. Compare the schematic obstacles.",
    "Compare relative grain size in the cooling figure and work hardening under repeated contact. The two illustrations have separate limits."
  ],
  "boundaries": [
    "Sources and limits",
    "Check material, condition, unit and whether a value was measured or calculated.",
    "Reference identifies sourced facts. Illustrative describes teaching approximations. Measured refers to third-party observations. Calibration requires independent validation.",
    "The fe-fe3c-teaching-v2 diagram describes metastable binary equilibrium. Use material history to discuss actual transformations.",
    "The lumped solidification model uses a repeatable seed. Time, size and heat loss are normalised. Reproducibility alone cannot establish physical accuracy."
  ],
  "ferrite": [
    "Ferrite · α iron",
    "BCC ferrite holds little interstitial carbon. Compare its centre atom with face centres in austenite."
  ],
  "delta-ferrite": [
    "δ ferrite · high-temperature BCC",
    "Pure iron first freezes as BCC δ ferrite. Slow cooling through about 1394 °C gives FCC γ iron."
  ],
  "austenite": [
    "Austenite · γ iron",
    "Austenite is an FCC iron solution. The time available for carbon redistribution affects cooling products."
  ],
  "cementite": [
    "Cementite · stoichiometry",
    "Orthorhombic Fe₃C has three iron atoms per carbon. Find its carbon-rich lamellae in pearlite."
  ],
  "proeutectoid-ferrite": [
    "Proeutectoid ferrite",
    "In hypoeutectoid steel early BCC ferrite rejects carbon into remaining austenite before pearlite forms."
  ],
  "proeutectoid-cementite": [
    "Proeutectoid cementite",
    "In hypereutectoid steel early cementite lowers the carbon content of remaining austenite. Its phase is also found in pearlite."
  ],
  "fcc": [
    "Copper, aluminium and FCC",
    "Both pure metals are FCC at ambient pressure when solid. Neighbouring grains can have different orientations."
  ],
  "hcp": [
    "HCP stacking",
    "Rotate the prism to see the offset intermediate layer between two aligned layers."
  ],
  "primary-austenite-products": [
    "Products of primary austenite",
    "In hypoeutectic iron primary austenite forms before ledeburite. Both sources of austenite can transform. The figure follows only the eutectic."
  ],
  "primary-cementite": [
    "Primary cementite",
    "In hypereutectic white iron primary cementite precedes ledeburite. Its composition remains Fe₃C."
  ],
  "pure-iron": [
    "Pure iron and the Curie transition",
    "Pick a plateau to compare liquid, δ, γ and α iron. What changes near 770 °C?"
  ],
  "undercooling": [
    "Undercooling and nucleation",
    "Liquid may pass below melting before stable nuclei appear. The cursor shows the first saved sample. The model uses finer internal steps to find activation temperature."
  ],
  "latent-heat": [
    "Latent heat and recalescence",
    "Temperature can rise briefly if latent heat release exceeds heat removal. Explore neighbouring points in the two-phase interval."
  ],
  "grain-size": [
    "Relative grain size after freezing",
    "Inspect the final nucleus count. With more nuclei in the same volume, each grain occupies a smaller average volume in this model."
  ]
};
