# Corinthius

Corinthius is a fictional planet you can explore in an interactive orbital model. Stand on the shore at Clover Point, watch two lights cross the evening sky, then switch to an orbital view to see what put them there.

## Open the model

[Download the project as a ZIP](https://github.com/smccolm/Corinthius/archive/refs/heads/main.zip), extract it, and open `index.html` in a browser. Keep the files together. The model runs offline without a build step or a local server.

## Find the double evening star

1. Choose **Corinthius → Victoria** to look out from Clover Point.
2. Select **Double evening star**. The clock jumps to a favorable evening and pauses with the pair in view.
3. Press **Space** to watch the lights move across the fixed field of view. Zoom out until they merge, then zoom back in to separate them.
4. Choose **L5** to see the pair at true scale. The two bodies orbit one another 100,000 km apart. Their shared center stays 60° behind Corinthius on its path around the star.

## Other places to explore

| View | Try this |
| --- | --- |
| **Corinthius → Globe** | Select **Day 0** and turn off **Clouds** to see the retreating ice sheet and Lake Agassiz. The terrain imagines Earth about 10,000 years ago. |
| **Corinthius → Victoria** | Choose **Waterline**, then compare **Next low** and **Next high**. Click the 24-hour tide curve to visit a time in between. |
| **Corinthius → Moon orbit** | Choose **True scale** to watch the planet and Moon circle their shared center of mass. |
| **System** | Switch to **1:1 scale**. Select a planet by its label and choose **Focus** to follow it. **Fit** brings the whole system back into view. |
| **Lightbox** | Explore 4,096 neighboring stellar systems. Choose **Nearest** to find the closest one at the current time. |

## Time and experiments

Use **J** to run backward, **K** to pause, and **L** to run forward. **Space** toggles playback. Open **Guide** for the full controls and the assumptions behind each view.

Use **Save** before editing an orbit. Rewinding time uses the current settings. **Open** restores a saved JSON file with the clock paused.

Planetary orbits follow a two-body model with optional precession. The simulation omits collisions and long-term stability calculations. The weather and tides describe the fictional setting.

## Development

Run the test suite from the project directory with [Node.js](https://nodejs.org/).

```sh
node --test
```

The code is available under the [MIT License](Licenses/MIT.txt). See [Surface sources and credits](Licenses/Surface.md) for the terrain, skyline, tides, weather, clouds, and Moon.
