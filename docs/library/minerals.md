# Minerals and ores

[Open the collection](https://samg-coder.github.io/ProcThreeTree/?collection=minerals) · [Compare all 100](https://samg-coder.github.io/ProcThreeTree/?collection=minerals&library=details&sort=height-desc) · [Rocks and formations](rocks.md)

![One hundred minerals rendered in Three.js, listed below in row order](../images/minerals.webp)

Choose **Asset type → Rocks & minerals**. The category menu then lists the rocks and, below them, the minerals in five groups: quartz, geodes, crystals, ores and native metals.

Each model follows the usual crystal habit, colour and lustre of its mineral. Crystal faces are built from their real angles, so quartz ends in six-sided points and pyrite grows in striated cubes. The tables link the reference used for every model. They are artistic models for scenes, not aids for identifying a find.

## Working with minerals

- **Shape** sets height, width and depth. **Crystal size** and **Crystal count** change clusters, crusts, geodes and sprays. A new seed grows another specimen of the same kind.
- **Finish** offers natural, fractured, worn and polished. A fractured specimen has more broken crystal tips.
- **Material** adds an accent colour, **Clarity** for light inside clear crystals and **Metallic** for ores and metals.
- **LODs** drop the smallest crystals first. Each mineral is one mesh and one draw call.

In WebGL, metals and gems reflect a soft studio sky made from the scene's hemisphere light. A scene with an environment map uses that map instead. The WebGPU material always needs `scene.environment` for metals, and shows clear crystals as glossy solids.

## Quartz

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=quartz)

| Open model | Composition | Default height | Reference |
| --- | --- | ---: | --- |
| [Clear Quartz Cluster](https://samg-coder.github.io/ProcThreeTree/?species=Clear%20Quartz%20Cluster) | SiO₂ | 14 cm | [Quartz](https://en.wikipedia.org/wiki/Quartz) |
| [Amethyst Cluster](https://samg-coder.github.io/ProcThreeTree/?species=Amethyst%20Cluster) | SiO₂ + Fe | 12 cm | [Amethyst](https://en.wikipedia.org/wiki/Amethyst) |
| [Citrine Cluster](https://samg-coder.github.io/ProcThreeTree/?species=Citrine%20Cluster) | SiO₂ + Fe | 13 cm | [Citrine](https://en.wikipedia.org/wiki/Citrine) |
| [Smoky Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Smoky%20Quartz) | SiO₂ | 19 cm | [Smoky quartz](https://en.wikipedia.org/wiki/Smoky_quartz) |
| [Rose Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Rose%20Quartz) | SiO₂ + dumortierite | 9 cm | [Rose quartz](https://en.wikipedia.org/wiki/Rose_quartz) |
| [Milky Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Milky%20Quartz) | SiO₂ + fluid | 13 cm | [Quartz](https://en.wikipedia.org/wiki/Quartz) |
| [Rutilated Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Rutilated%20Quartz) | SiO₂ + TiO₂ | 10 cm | [Rutilated quartz](https://en.wikipedia.org/wiki/Rutilated_quartz) |
| [Herkimer Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Herkimer%20Quartz) | SiO₂ | 7.5 cm | [Herkimer diamond](https://en.wikipedia.org/wiki/Herkimer_diamond) |
| [Scepter Amethyst](https://samg-coder.github.io/ProcThreeTree/?species=Scepter%20Amethyst) | SiO₂ + Fe | 12 cm | [Amethyst](https://en.wikipedia.org/wiki/Amethyst) |
| [Green Aventurine](https://samg-coder.github.io/ProcThreeTree/?species=Green%20Aventurine) | SiO₂ + fuchsite | 8 cm | [Aventurine](https://en.wikipedia.org/wiki/Aventurine) |
| [Tiger’s Eye](https://samg-coder.github.io/ProcThreeTree/?species=Tiger%E2%80%99s%20Eye) | SiO₂ + goethite | 7 cm | [Tiger's eye](https://en.wikipedia.org/wiki/Tiger's_eye) |
| [Blue Chalcedony](https://samg-coder.github.io/ProcThreeTree/?species=Blue%20Chalcedony) | SiO₂ | 7.5 cm | [Chalcedony](https://en.wikipedia.org/wiki/Chalcedony) |
| [Carnelian](https://samg-coder.github.io/ProcThreeTree/?species=Carnelian) | SiO₂ + Fe₂O₃ | 4.5 cm | [Carnelian](https://en.wikipedia.org/wiki/Carnelian) |
| [Brecciated Jasper](https://samg-coder.github.io/ProcThreeTree/?species=Brecciated%20Jasper) | SiO₂ + Fe₂O₃ | 9 cm | [Jasper](https://en.wikipedia.org/wiki/Jasper) |
| [Chrysoprase](https://samg-coder.github.io/ProcThreeTree/?species=Chrysoprase) | SiO₂ + Ni | 7.5 cm | [Chrysoprase](https://en.wikipedia.org/wiki/Chrysoprase) |
| [Boulder Opal](https://samg-coder.github.io/ProcThreeTree/?species=Boulder%20Opal) | SiO₂·nH₂O | 8 cm | [Opal](https://en.wikipedia.org/wiki/Opal) |

## Geodes and nodules

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=geodes)

| Open model | Composition | Default height | Reference |
| --- | --- | ---: | --- |
| [Amethyst Geode](https://samg-coder.github.io/ProcThreeTree/?species=Amethyst%20Geode) | SiO₂ + Fe | 20 cm | [Amethyst](https://en.wikipedia.org/wiki/Amethyst) |
| [Amethyst Cathedral](https://samg-coder.github.io/ProcThreeTree/?species=Amethyst%20Cathedral) | SiO₂ + Fe | 110 cm | [Amethyst](https://en.wikipedia.org/wiki/Amethyst) |
| [Quartz Geode](https://samg-coder.github.io/ProcThreeTree/?species=Quartz%20Geode) | SiO₂ | 11 cm | [Geode](https://en.wikipedia.org/wiki/Geode) |
| [Citrine Geode](https://samg-coder.github.io/ProcThreeTree/?species=Citrine%20Geode) | SiO₂ + Fe | 17 cm | [Citrine](https://en.wikipedia.org/wiki/Citrine) |
| [Celestine Geode](https://samg-coder.github.io/ProcThreeTree/?species=Celestine%20Geode) | SrSO₄ | 24 cm | [Celestine (mineral)](https://en.wikipedia.org/wiki/Celestine_%28mineral%29) |
| [Calcite Geode](https://samg-coder.github.io/ProcThreeTree/?species=Calcite%20Geode) | CaCO₃ | 16 cm | [Calcite](https://en.wikipedia.org/wiki/Calcite) |
| [Smoky Quartz Geode](https://samg-coder.github.io/ProcThreeTree/?species=Smoky%20Quartz%20Geode) | SiO₂ | 13 cm | [Smoky quartz](https://en.wikipedia.org/wiki/Smoky_quartz) |
| [Agate Geode](https://samg-coder.github.io/ProcThreeTree/?species=Agate%20Geode) | SiO₂ | 12 cm | [Agate](https://en.wikipedia.org/wiki/Agate) |
| [Fortification Agate](https://samg-coder.github.io/ProcThreeTree/?species=Fortification%20Agate) | SiO₂ | 10 cm | [Agate](https://en.wikipedia.org/wiki/Agate) |
| [Thunderegg](https://samg-coder.github.io/ProcThreeTree/?species=Thunderegg) | SiO₂ + rhyolite | 9.5 cm | [Thunderegg](https://en.wikipedia.org/wiki/Thunderegg) |
| [Septarian Nodule](https://samg-coder.github.io/ProcThreeTree/?species=Septarian%20Nodule) | CaCO₃ + clay | 13 cm | [Concretion](https://en.wikipedia.org/wiki/Concretion) |
| [Okenite Geode](https://samg-coder.github.io/ProcThreeTree/?species=Okenite%20Geode) | CaSi₂O₅·2H₂O | 12 cm | [Okenite](https://en.wikipedia.org/wiki/Okenite) |

## Crystals and gemstones

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=crystals)

| Open model | Composition | Default height | Reference |
| --- | --- | ---: | --- |
| [Purple Fluorite](https://samg-coder.github.io/ProcThreeTree/?species=Purple%20Fluorite) | CaF₂ | 9 cm | [Fluorite](https://en.wikipedia.org/wiki/Fluorite) |
| [Green Fluorite](https://samg-coder.github.io/ProcThreeTree/?species=Green%20Fluorite) | CaF₂ | 8.5 cm | [Fluorite](https://en.wikipedia.org/wiki/Fluorite) |
| [Halite](https://samg-coder.github.io/ProcThreeTree/?species=Halite) | NaCl | 9 cm | [Halite](https://en.wikipedia.org/wiki/Halite) |
| [Dogtooth Calcite](https://samg-coder.github.io/ProcThreeTree/?species=Dogtooth%20Calcite) | CaCO₃ | 12 cm | [Calcite](https://en.wikipedia.org/wiki/Calcite) |
| [Iceland Spar](https://samg-coder.github.io/ProcThreeTree/?species=Iceland%20Spar) | CaCO₃ | 5.5 cm | [Iceland spar](https://en.wikipedia.org/wiki/Iceland_spar) |
| [Pink Dolomite](https://samg-coder.github.io/ProcThreeTree/?species=Pink%20Dolomite) | CaMg(CO₃)₂ | 8 cm | [Dolomite (mineral)](https://en.wikipedia.org/wiki/Dolomite_%28mineral%29) |
| [Aragonite Star](https://samg-coder.github.io/ProcThreeTree/?species=Aragonite%20Star) | CaCO₃ | 5.5 cm | [Aragonite](https://en.wikipedia.org/wiki/Aragonite) |
| [Golden Barite](https://samg-coder.github.io/ProcThreeTree/?species=Golden%20Barite) | BaSO₄ | 10 cm | [Baryte](https://en.wikipedia.org/wiki/Baryte) |
| [Selenite](https://samg-coder.github.io/ProcThreeTree/?species=Selenite) | CaSO₄·2H₂O | 18 cm | [Selenite (gypsum)](https://en.wikipedia.org/wiki/Selenite_%28gypsum%29) |
| [Desert Rose](https://samg-coder.github.io/ProcThreeTree/?species=Desert%20Rose) | CaSO₄·2H₂O | 8 cm | [Desert rose (crystal)](https://en.wikipedia.org/wiki/Desert_rose_%28crystal%29) |
| [Blue Apatite](https://samg-coder.github.io/ProcThreeTree/?species=Blue%20Apatite) | Ca₅(PO₄)₃(F,Cl,OH) | 7 cm | [Apatite](https://en.wikipedia.org/wiki/Apatite) |
| [Aquamarine](https://samg-coder.github.io/ProcThreeTree/?species=Aquamarine) | Be₃Al₂Si₆O₁₈ | 11 cm | [Aquamarine (gem)](https://en.wikipedia.org/wiki/Aquamarine_%28gem%29) |
| [Emerald](https://samg-coder.github.io/ProcThreeTree/?species=Emerald) | Be₃Al₂Si₆O₁₈ + Cr | 6 cm | [Emerald](https://en.wikipedia.org/wiki/Emerald) |
| [Watermelon Tourmaline](https://samg-coder.github.io/ProcThreeTree/?species=Watermelon%20Tourmaline) | Na(Li,Al)₃Al₆(BO₃)₃Si₆O₁₈(OH)₄ | 10 cm | [Tourmaline](https://en.wikipedia.org/wiki/Tourmaline) |
| [Black Tourmaline](https://samg-coder.github.io/ProcThreeTree/?species=Black%20Tourmaline) | NaFe₃Al₆(BO₃)₃Si₆O₁₈(OH)₄ | 11 cm | [Tourmaline](https://en.wikipedia.org/wiki/Tourmaline) |
| [Almandine Garnet](https://samg-coder.github.io/ProcThreeTree/?species=Almandine%20Garnet) | Fe₃Al₂(SiO₄)₃ | 9 cm | [Almandine](https://en.wikipedia.org/wiki/Almandine) |
| [Spessartine Garnet](https://samg-coder.github.io/ProcThreeTree/?species=Spessartine%20Garnet) | Mn₃Al₂(SiO₄)₃ | 6 cm | [Spessartine](https://en.wikipedia.org/wiki/Spessartine) |
| [Imperial Topaz](https://samg-coder.github.io/ProcThreeTree/?species=Imperial%20Topaz) | Al₂SiO₄(F,OH)₂ | 5.5 cm | [Topaz](https://en.wikipedia.org/wiki/Topaz) |
| [Ruby](https://samg-coder.github.io/ProcThreeTree/?species=Ruby) | Al₂O₃ + Cr | 5 cm | [Ruby](https://en.wikipedia.org/wiki/Ruby) |
| [Blue Sapphire](https://samg-coder.github.io/ProcThreeTree/?species=Blue%20Sapphire) | Al₂O₃ + Fe, Ti | 4 cm | [Sapphire](https://en.wikipedia.org/wiki/Sapphire) |
| [Red Spinel](https://samg-coder.github.io/ProcThreeTree/?species=Red%20Spinel) | MgAl₂O₄ | 5 cm | [Spinel](https://en.wikipedia.org/wiki/Spinel) |
| [Peridot](https://samg-coder.github.io/ProcThreeTree/?species=Peridot) | (Mg,Fe)₂SiO₄ | 4.5 cm | [Peridot](https://en.wikipedia.org/wiki/Peridot) |
| [Blue Kyanite](https://samg-coder.github.io/ProcThreeTree/?species=Blue%20Kyanite) | Al₂SiO₅ | 9 cm | [Kyanite](https://en.wikipedia.org/wiki/Kyanite) |
| [Staurolite Cross](https://samg-coder.github.io/ProcThreeTree/?species=Staurolite%20Cross) | Fe₂Al₉Si₄O₂₂(OH)₂ | 4.5 cm | [Staurolite](https://en.wikipedia.org/wiki/Staurolite) |
| [Epidote](https://samg-coder.github.io/ProcThreeTree/?species=Epidote) | Ca₂(Al,Fe)₃(SiO₄)₃(OH) | 9 cm | [Epidote](https://en.wikipedia.org/wiki/Epidote) |
| [Rhodonite](https://samg-coder.github.io/ProcThreeTree/?species=Rhodonite) | MnSiO₃ | 8 cm | [Rhodonite](https://en.wikipedia.org/wiki/Rhodonite) |
| [Labradorite](https://samg-coder.github.io/ProcThreeTree/?species=Labradorite) | (Ca,Na)(Al,Si)₄O₈ | 10 cm | [Labradorite](https://en.wikipedia.org/wiki/Labradorite) |
| [Amazonite](https://samg-coder.github.io/ProcThreeTree/?species=Amazonite) | KAlSi₃O₈ + Pb | 10 cm | [Amazonite](https://en.wikipedia.org/wiki/Amazonite) |
| [Lapis Lazuli](https://samg-coder.github.io/ProcThreeTree/?species=Lapis%20Lazuli) | (Na,Ca)₈(AlSiO₄)₆(S,SO₄,Cl)₂ | 8.5 cm | [Lapis lazuli](https://en.wikipedia.org/wiki/Lapis_lazuli) |
| [Turquoise](https://samg-coder.github.io/ProcThreeTree/?species=Turquoise) | CuAl₆(PO₄)₄(OH)₈·4H₂O | 7 cm | [Turquoise](https://en.wikipedia.org/wiki/Turquoise) |
| [Nephrite Jade](https://samg-coder.github.io/ProcThreeTree/?species=Nephrite%20Jade) | Ca₂(Mg,Fe)₅Si₈O₂₂(OH)₂ | 7 cm | [Jade](https://en.wikipedia.org/wiki/Jade) |
| [Muscovite Mica](https://samg-coder.github.io/ProcThreeTree/?species=Muscovite%20Mica) | KAl₂(AlSi₃O₁₀)(OH)₂ | 8 cm | [Muscovite](https://en.wikipedia.org/wiki/Muscovite) |
| [Lepidolite](https://samg-coder.github.io/ProcThreeTree/?species=Lepidolite) | K(Li,Al)₃(Si,Al)₄O₁₀(F,OH)₂ | 7.5 cm | [Lepidolite](https://en.wikipedia.org/wiki/Lepidolite) |
| [Stilbite](https://samg-coder.github.io/ProcThreeTree/?species=Stilbite) | NaCa₄(Si₂₇Al₉)O₇₂·28H₂O | 9 cm | [Stilbite](https://en.wikipedia.org/wiki/Stilbite) |
| [Natrolite](https://samg-coder.github.io/ProcThreeTree/?species=Natrolite) | Na₂Al₂Si₃O₁₀·2H₂O | 8 cm | [Natrolite](https://en.wikipedia.org/wiki/Natrolite) |
| [Green Apophyllite](https://samg-coder.github.io/ProcThreeTree/?species=Green%20Apophyllite) | KCa₄Si₈O₂₀(F,OH)·8H₂O | 8 cm | [Apophyllite](https://en.wikipedia.org/wiki/Apophyllite) |
| [Prehnite](https://samg-coder.github.io/ProcThreeTree/?species=Prehnite) | Ca₂Al₂Si₃O₁₀(OH)₂ | 8 cm | [Prehnite](https://en.wikipedia.org/wiki/Prehnite) |
| [Dioptase](https://samg-coder.github.io/ProcThreeTree/?species=Dioptase) | CuSiO₃·H₂O | 6 cm | [Dioptase](https://en.wikipedia.org/wiki/Dioptase) |
| [Autunite](https://samg-coder.github.io/ProcThreeTree/?species=Autunite) | Ca(UO₂)₂(PO₄)₂·11H₂O | 5.5 cm | [Autunite](https://en.wikipedia.org/wiki/Autunite) |
| [Torbernite](https://samg-coder.github.io/ProcThreeTree/?species=Torbernite) | Cu(UO₂)₂(PO₄)₂·12H₂O | 5 cm | [Torbernite](https://en.wikipedia.org/wiki/Torbernite) |
| [Crocoite](https://samg-coder.github.io/ProcThreeTree/?species=Crocoite) | PbCrO₄ | 7 cm | [Crocoite](https://en.wikipedia.org/wiki/Crocoite) |
| [Charoite](https://samg-coder.github.io/ProcThreeTree/?species=Charoite) | K(Ca,Na)₂Si₄O₁₀(OH,F)·H₂O | 8 cm | [Charoite](https://en.wikipedia.org/wiki/Charoite) |
| [Native Sulfur](https://samg-coder.github.io/ProcThreeTree/?species=Native%20Sulfur) | S | 7.5 cm | [Sulfur](https://en.wikipedia.org/wiki/Sulfur) |
| [Diamond in Kimberlite](https://samg-coder.github.io/ProcThreeTree/?species=Diamond%20in%20Kimberlite) | C | 5 cm | [Diamond](https://en.wikipedia.org/wiki/Diamond) |

## Ores

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=ores)

| Open model | Composition | Default height | Reference |
| --- | --- | ---: | --- |
| [Pyrite Cubes](https://samg-coder.github.io/ProcThreeTree/?species=Pyrite%20Cubes) | FeS₂ | 7.5 cm | [Pyrite](https://en.wikipedia.org/wiki/Pyrite) |
| [Chalcopyrite](https://samg-coder.github.io/ProcThreeTree/?species=Chalcopyrite) | CuFeS₂ | 8 cm | [Chalcopyrite](https://en.wikipedia.org/wiki/Chalcopyrite) |
| [Bornite](https://samg-coder.github.io/ProcThreeTree/?species=Bornite) | Cu₅FeS₄ | 8 cm | [Bornite](https://en.wikipedia.org/wiki/Bornite) |
| [Galena](https://samg-coder.github.io/ProcThreeTree/?species=Galena) | PbS | 7.5 cm | [Galena](https://en.wikipedia.org/wiki/Galena) |
| [Sphalerite](https://samg-coder.github.io/ProcThreeTree/?species=Sphalerite) | (Zn,Fe)S | 7.5 cm | [Sphalerite](https://en.wikipedia.org/wiki/Sphalerite) |
| [Specular Hematite](https://samg-coder.github.io/ProcThreeTree/?species=Specular%20Hematite) | Fe₂O₃ | 7 cm | [Hematite](https://en.wikipedia.org/wiki/Hematite) |
| [Kidney Hematite](https://samg-coder.github.io/ProcThreeTree/?species=Kidney%20Hematite) | Fe₂O₃ | 8.5 cm | [Hematite](https://en.wikipedia.org/wiki/Hematite) |
| [Magnetite](https://samg-coder.github.io/ProcThreeTree/?species=Magnetite) | Fe₃O₄ | 7 cm | [Magnetite](https://en.wikipedia.org/wiki/Magnetite) |
| [Goethite](https://samg-coder.github.io/ProcThreeTree/?species=Goethite) | FeO(OH) | 8 cm | [Goethite](https://en.wikipedia.org/wiki/Goethite) |
| [Banded Iron Ore](https://samg-coder.github.io/ProcThreeTree/?species=Banded%20Iron%20Ore) | Fe₂O₃ + Fe₃O₄ + SiO₂ | 12 cm | [Banded iron formation](https://en.wikipedia.org/wiki/Banded_iron_formation) |
| [Malachite](https://samg-coder.github.io/ProcThreeTree/?species=Malachite) | Cu₂CO₃(OH)₂ | 8.5 cm | [Malachite](https://en.wikipedia.org/wiki/Malachite) |
| [Azurite](https://samg-coder.github.io/ProcThreeTree/?species=Azurite) | Cu₃(CO₃)₂(OH)₂ | 7.5 cm | [Azurite](https://en.wikipedia.org/wiki/Azurite) |
| [Cinnabar](https://samg-coder.github.io/ProcThreeTree/?species=Cinnabar) | HgS | 7.5 cm | [Cinnabar](https://en.wikipedia.org/wiki/Cinnabar) |
| [Stibnite](https://samg-coder.github.io/ProcThreeTree/?species=Stibnite) | Sb₂S₃ | 16 cm | [Stibnite](https://en.wikipedia.org/wiki/Stibnite) |
| [Molybdenite](https://samg-coder.github.io/ProcThreeTree/?species=Molybdenite) | MoS₂ | 7 cm | [Molybdenite](https://en.wikipedia.org/wiki/Molybdenite) |
| [Cassiterite](https://samg-coder.github.io/ProcThreeTree/?species=Cassiterite) | SnO₂ | 6.5 cm | [Cassiterite](https://en.wikipedia.org/wiki/Cassiterite) |
| [Rutile](https://samg-coder.github.io/ProcThreeTree/?species=Rutile) | TiO₂ | 7.5 cm | [Rutile](https://en.wikipedia.org/wiki/Rutile) |
| [Bauxite](https://samg-coder.github.io/ProcThreeTree/?species=Bauxite) | Al(OH)₃ + AlO(OH) | 10 cm | [Bauxite](https://en.wikipedia.org/wiki/Bauxite) |
| [Rhodochrosite](https://samg-coder.github.io/ProcThreeTree/?species=Rhodochrosite) | MnCO₃ | 6.5 cm | [Rhodochrosite](https://en.wikipedia.org/wiki/Rhodochrosite) |
| [Vanadinite](https://samg-coder.github.io/ProcThreeTree/?species=Vanadinite) | Pb₅(VO₄)₃Cl | 5.5 cm | [Vanadinite](https://en.wikipedia.org/wiki/Vanadinite) |
| [Wulfenite](https://samg-coder.github.io/ProcThreeTree/?species=Wulfenite) | PbMoO₄ | 5.5 cm | [Wulfenite](https://en.wikipedia.org/wiki/Wulfenite) |
| [Smithsonite](https://samg-coder.github.io/ProcThreeTree/?species=Smithsonite) | ZnCO₃ | 7.5 cm | [Smithsonite](https://en.wikipedia.org/wiki/Smithsonite) |

## Native metals

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=nativeMetals)

| Open model | Composition | Default height | Reference |
| --- | --- | ---: | --- |
| [Gold Nugget](https://samg-coder.github.io/ProcThreeTree/?species=Gold%20Nugget) | Au | 3.2 cm | [Gold](https://en.wikipedia.org/wiki/Gold) |
| [Gold in Quartz](https://samg-coder.github.io/ProcThreeTree/?species=Gold%20in%20Quartz) | Au + SiO₂ | 8 cm | [Gold](https://en.wikipedia.org/wiki/Gold) |
| [Native Copper](https://samg-coder.github.io/ProcThreeTree/?species=Native%20Copper) | Cu | 8.5 cm | [Native copper](https://en.wikipedia.org/wiki/Native_copper) |
| [Native Silver](https://samg-coder.github.io/ProcThreeTree/?species=Native%20Silver) | Ag | 7.5 cm | [Silver](https://en.wikipedia.org/wiki/Silver) |
| [Bismuth Crystal](https://samg-coder.github.io/ProcThreeTree/?species=Bismuth%20Crystal) | Bi | 6 cm | [Bismuth](https://en.wikipedia.org/wiki/Bismuth) |
| [Platinum Nugget](https://samg-coder.github.io/ProcThreeTree/?species=Platinum%20Nugget) | Pt | 2.4 cm | [Platinum](https://en.wikipedia.org/wiki/Platinum) |

## Three.js

```js
import { createRock, findMinerals } from 'threejs-tree-gen'

const ores = findMinerals({ tags: ['ore', 'metallic'] })
const geode = createRock({
  species: 'Amethyst Geode',
  seed: 912,
  crystalSize: 1.2,
  height: 0.3,
})
scene.add(geode)
```

`mineralCatalog` holds the 100 records. `findRocks` still returns only the 25 rocks, and `findAssets({ kind: 'rock' })` returns both.
