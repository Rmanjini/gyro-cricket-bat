# Gyro Cricket Bat

Swing a real bat and hit the ball on screen. An ESP32 and an MPU6050 motion sensor on the bat send every movement to a browser game over Bluetooth.

![Gameplay](docs/gameplay.gif)

*This clip was played with the keyboard. [Watch it in better quality](docs/gameplay.mp4).*

### [Install and play in your browser](https://rmanjini.github.io/gyro-cricket-bat/)

No software to install. Use **Chrome or Edge on a computer**. No bat yet? Play with the Space, V and B keys.

## Set it up

**You need:** a regular ESP32 board (30 or 38 pins), an MPU6050, 4 jumper wires and a USB **data** cable.

**1. Connect the wires** (USB unplugged)

| ESP32 | MPU6050 |
|---|---|
| GND | GND |
| 3V3 (never VIN or 5V) | VCC |
| D18 | SDA |
| D19 | SCL |

![Wiring](docs/wiring.png)

There is also a [picture manual](Cricket-Bat-Build-Manual.pdf).

**2. Upload the code.** Open the [install page](https://rmanjini.github.io/gyro-cricket-bat/), plug in the ESP32 and click **Install**. This replaces the program on the board.

**3. Play.** Open the game, click **Connect bat (Bluetooth)**, choose **CricketBat**, press **Set my stance**, then **Start batting**.

> **Stay safe:** air swings only. Never hit a real ball. Tape everything down and keep people, pets and screens well away.

## If something goes wrong

| Problem | Try this |
|---|---|
| No port in the list | Use another USB cable; many only charge. Some boards need the CP210x or CH340 driver. |
| Install stops at "Connecting" | Hold **BOOT** on the ESP32 until it starts. |
| CricketBat is not in the list | Press **EN** once. On a Mac, allow Chrome under Privacy & Security > Bluetooth. |
| Dot is green but the bat does not move | Check the 4 wires. |
| Bluetooth will not work | Keep the cable in and click **Use USB cable**. |
| Always early or late | Play one over on Easy; it learns your timing. |

## Run it without the website

Download this repository and double-click `game/batting-test.html`, or run `python3 -m http.server` in the folder and open `http://localhost:8000`.

To upload with the Arduino IDE: install the **esp32** boards package (built with 2.0.17), open `BatSensorBLE/BatSensorBLE.ino`, choose **ESP32 Dev Module** and press Upload. No extra libraries are needed.

## What is inside

| Folder | What it does |
|---|---|
| `BatSensorBLE/` | ESP32 code |
| `firmware/` | Ready-made file for the Install button |
| `game/` | The game. `js/bat-pose.js` tracks the bat, `js/bat-contact.js` finds the hit, `js/batting-rules.js` scores it |
| `game/human3d-src/` | Source of the 3D players |

Tests: `node game/js/test-batting-rules.js`, `node game/js/test-bat-contact.js`, `node game/js/test-bat-pose.js`

## Credits

- Idea: [ESP32 MPU6050 motion controlled cricket game](https://circuitdigest.com/microcontroller-projects/esp32-mpu6050-motion-controlled-cricket-game) by Circuit Digest. Their code and assets are not included here.
- 3D human: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT)
- 3D engine: [three.js](https://threejs.org) (MIT)
- Browser installer: [ESP Web Tools](https://esphome.github.io/esp-web-tools/) (Apache-2.0)

Code in this repository: [MIT licence](LICENSE).
