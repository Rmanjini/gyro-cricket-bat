// Cricket bat sensor over Bluetooth (and USB when plugged in). Wiring: VCC-3V3, GND-GND, SDA-D18, SCL-D19.
#include <Wire.h>
#include <BLEDevice.h>
#include <BLE2902.h>

#define SDA_PIN 18
#define SCL_PIN 19
#define SERVICE_ID "7a1c0001-5b0e-4c1e-9d3a-0ba75e450001"
#define DATA_ID    "7a1c0002-5b0e-4c1e-9d3a-0ba75e450001"

const uint8_t MPU = 0x68;
struct __attribute__((packed)) Packet { uint32_t ms; int16_t v[6]; };   // 16 bytes: ax ay az (/2048 = g), gx gy gz (/16.4 = deg/s)

BLECharacteristic *data; BLE2902 *subscribed; BLEServer *server;
esp_bd_addr_t peer; bool askedFast = false; unsigned long subscribedAt = 0;
volatile bool linked = false, advertise = false;
bool sensorOk = false;
int16_t zero[3] = {0, 0, 0};
unsigned long lastRead = 0, lastTry = 0;

struct Link : BLEServerCallbacks {
  void onConnect(BLEServer *s, esp_ble_gatts_cb_param_t *p) override {
    memcpy(peer, p->connect.remote_bda, sizeof peer); askedFast = false; linked = true;
  }
  void onDisconnect(BLEServer *) override { linked = false; subscribed->setNotifications(false); advertise = true; }
};

bool mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU); Wire.write(reg); Wire.write(val);
  return Wire.endTransmission() == 0;
}

bool startSensor() {
  bool ok = mpuWrite(0x6B, 0x00) && mpuWrite(0x1A, 0x01) && mpuWrite(0x1B, 0x18) && mpuWrite(0x1C, 0x18);   // wake, filter, 2000 deg/s, 16 g
  Serial.println(ok ? "MPU6050 OK" : "MPU6050 NOT FOUND - check the 4 wires");
  return ok;
}

bool readSensor(int16_t *v) {
  Wire.beginTransmission(MPU); Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(MPU, (uint8_t)14, (uint8_t)true) != 14) return false;
  for (int i = 0; i < 7; i++) {
    uint8_t hi = Wire.read(), lo = Wire.read(); int16_t x = (int16_t)(hi << 8 | lo);
    if (i < 3) v[i] = x; else if (i > 3) v[i - 1] = x;                  // number 3 is temperature
  }
  return true;
}

// Whenever the bat has been still for a second, that reading becomes "zero". No need to hold it still at power-on.
void learnZero(const int16_t *g) {
  static int32_t sum[3]; static int16_t lo[3], hi[3]; static int n = 0;
  for (int i = 0; i < 3; i++) {
    if (!n) { sum[i] = 0; lo[i] = hi[i] = g[i]; }
    sum[i] += g[i]; lo[i] = min(lo[i], g[i]); hi[i] = max(hi[i], g[i]);
  }
  if (++n < 100) return;
  n = 0;
  for (int i = 0; i < 3; i++) if (hi[i] - lo[i] > 33 || abs(sum[i] / 100) > 500) return;   // moved over 2 deg/s, or too big to be an offset
  for (int i = 0; i < 3; i++) zero[i] = sum[i] / 100;
}

void setup() {
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN); Wire.setClock(400000); Wire.setTimeOut(20);
  delay(100);
  sensorOk = startSensor();

  BLEDevice::init("CricketBat");
  server = BLEDevice::createServer(); server->setCallbacks(new Link());
  BLEService *service = server->createService(SERVICE_ID);
  data = service->createCharacteristic(DATA_ID, BLECharacteristic::PROPERTY_NOTIFY);
  subscribed = new BLE2902(); data->addDescriptor(subscribed);
  service->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_ID); BLEDevice::getAdvertising()->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Bluetooth ready: CricketBat");
}

void loop() {
  if (advertise) { advertise = false; delay(200); BLEDevice::startAdvertising(); }
  unsigned long now = millis();
  if (now - lastRead < 10) { delay(1); return; }
  lastRead += 10; if (now - lastRead > 50) lastRead = now;              // steady 100 a second

  Packet p; p.ms = now;
  if (!sensorOk || !readSensor(p.v)) {                                   // a wire came loose: keep trying
    sensorOk = false;
    if (now - lastTry > 1000) { lastTry = now; sensorOk = startSensor(); }
    return;
  }
  learnZero(p.v + 3);
  for (int i = 0; i < 3; i++) p.v[3 + i] = constrain((int32_t)p.v[3 + i] - zero[i], -32768, 32767);
  if (linked && subscribed->getNotifications()) {
    data->setValue((uint8_t *)&p, sizeof p); data->notify();
    // Ask for a faster link only once data is flowing: asking during connection makes a Mac drop it.
    if (!askedFast) { askedFast = true; subscribedAt = now; }
    else if (subscribedAt && now - subscribedAt > 1500) { subscribedAt = 0; server->updateConnParams(peer, 12, 24, 0, 400); }
  }

  char b[80];
  int n = snprintf(b, sizeof b, "%.3f,%.3f,%.3f,%.1f,%.1f,%.1f,%lu\n", p.v[0] / 2048.0, p.v[1] / 2048.0, p.v[2] / 2048.0, p.v[3] / 16.4, p.v[4] / 16.4, p.v[5] / 16.4, now);
  if (Serial.availableForWrite() >= n) Serial.write((uint8_t *)b, n);
}
