# Corinthius surface

The globe, the orbit views and the inspector use three local textures
in [assets/surface.js](../assets/surface.js). Embedded WebP and JPEG
data URLs allow index.html to work offline.

## Terrain

Corinthius is an artistic reconstruction. Its starting image is
[Blue Marble, a seamless image mosaic of the Earth](https://science.nasa.gov/svs/blue-marble-a-seamless-image-mosaic-of-the-earth-wms/)
from NASA’s Scientific Visualization Studio, visualization 2915.
The [2,048 × 1,024 source](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-2048.png)
uses Terra/MODIS observations. Blue Marble data courtesy of Reto Stöckli,
NASA Goddard Space Flight Center. Visualization by Eric Sokolowsky.

The built-in image generation tool edited the cloud-free satellite map
to depict natural vegetation, waterways, ice and coastlines about 10,000
years ago without visible human land use. The result is a 1,774 × 887
equirectangular texture. Small geographic features, shorelines and glacier
margins are approximate. This adaptation is independent of NASA.

## Clover Point skyline

The Victoria view in [assets/surface.js](../assets/surface.js) includes
angular depth and shading samples derived from elevation grids, reviewed
on 2026-12-18. The samples cover 112°–248° and 58°–96° from true north.

- The [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services)
  supplied the regional 1 arc-second terrain. The two summit areas and
  intervening Olympic ridge use 1/3 arc-second data from tiles n48w124
  and n49w122. Compare the grid heights with the published heights for
  [Mount Olympus](https://home.nps.gov/olym/learn/nature/mountains.htm)
  and [Mount Baker](https://www.usgs.gov/volcanoes/mount-baker).
- Natural Resources Canada supplied the 1 m bare-earth grid for the first
  4 km toward Baker via [CanElevation HRDEM](https://nrcan.github.io/CanElevation/stac-dem-mosaics/),
  project `BC-Vancouver_Island_Sunshine_Coast_2018`, DTM, EPSG 3979.
  Contains information licensed under the
  [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada/).

Sightlines use a fixed 6,371 km sphere and an observer 1.8288 m above
nominal sea level at [Clover Point](https://apps.gov.bc.ca/pub/bcgnws/names/10213.html).
The simulation treats modern land heights as an approximation for
Corinthius. It does not reconstruct ancient sea levels, glacier thickness
or forest cover. The foreground, snow cover and other directions are
illustrative.

## Clouds

[Earth Clouds](https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg)
by [Solar System Scope](https://www.solarsystemscope.com/textures/),
used under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
The cloud texture retains this license. It was converted from JPEG to
WebP. The renderer scales it and uses its brightness for cloud opacity.
The weather renderer moves and blends sections of this field with
seasonal snow, sea ice and simulated cyclone bands.

## Moon

[CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/) from NASA’s
Scientific Visualization Studio, Ernie Wright, NASA/GSFC, Arizona State
University and the LRO mission. The [2,048 × 1,024 JPEG](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/lroc_color_2k.jpg)
uses LROC wide-angle images and polar laser altimeter data. It is centered
on the lunar prime meridian. The renderer adjusts contrast and lighting.

## Reconstruction references

- [Dalton and colleagues, NADI-1](https://research.manchester.ac.uk/en/publications/deglaciation-of-the-north-american-ice-sheet-complex-in-calendar-/)
  gives the timing and geography of the retreating North American ice.
- [The last Scandinavian ice](https://www.sciencedirect.com/science/article/pii/S027737911930469X)
  describes the remaining ice in northern Sweden.
- [Doggerland](https://utmsi.utexas.edu/science-and-the-sea/radio-program/doggerland/)
  gives a reference for the exposed southern North Sea.
- [Pollen records of the green Sahara](https://comptes-rendus.academie-sciences.fr/geoscience/articles/en/10.1016/j.crte.2009.06.007/)
  informed the mixture of grasslands and arid terrain across North Africa.
