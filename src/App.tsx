import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAPS, getMap } from './data/maps';
import { getCar, CARS } from './data/cars';
import type { Quality } from './game/scene';
import type { RaceResult } from './game/engine';
import type { NetClient } from './net/client';
import type { NetPlayer, RoomInfo } from './net/types';
import { submitScore } from './net/scores';
import Home from './screens/Home';
import Garage from './screens/Garage';
import MapSelect from './screens/MapSelect';
import Room from './screens/Room';
import RaceScreen from './screens/RaceScreen';
import Results from './screens/Results';
import Ranking from './screens/Ranking';
import SettingsScreen from './screens/Settings';
import CampusView from './screens/CampusView';

export type Screen = 'home' | 'maps' | 'campus' | 'garage' | 'room' | 'race' | 'results' | 'ranking' | 'settings';

export interface Settings {
  carId: string;
  mapId: string;
  timeOfDay: number;
  quality: Quality;
  volume: number;
  muted: boolean;
  name: string;
  opponents: number;
  difficulty: 0 | 1 | 2;
  laps?: number;
}

const DEFAULTS: Settings = {
  carId: 'gt',
  mapId: 'fjnu',
  timeOfDay: 16.1,
  quality: 'high',
  volume: 0.8,
  muted: false,
  name: '车手',
  opponents: 5,
  difficulty: 1,
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('qishan.settings');
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  return DEFAULTS;
}

interface NetRace {
  client: NetClient;
  room: RoomInfo;
  players: NetPlayer[];
}

export interface ResultView extends RaceResult {
  online: boolean;
  name: string;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [netRace, setNetRace] = useState<NetRace | null>(null);
  const [result, setResult] = useState<ResultView | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('qishan.settings', JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  const map = useMemo(() => getMap(settings.mapId), [settings.mapId]);
  const car = useMemo(() => getCar(settings.carId), [settings.carId]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const startRace = useCallback(() => {
    setResult(null);
    setScreen('race');
  }, []);

  const handleFinish = useCallback(
    async (r: RaceResult) => {
      setNetRace((n) => {
        n?.client.close();
        return null;
      });
      const entry = {
        name: settings.name || '车手',
        carId: settings.carId,
        time: Math.round(r.time * 1000),
        bestLap: Math.round((r.bestLap ?? r.time) * 1000),
        laps: r.laps,
      };
      const saved = await submitScore(r.mapId, entry);
      setResult({ ...r, online: saved.online, name: entry.name });
      setScreen('results');
    },
    [settings.carId, settings.name],
  );

  const exitRace = useCallback(() => {
    setNetRace((n) => {
      n?.client.close();
      return null;
    });
    setScreen('home');
  }, []);

  return (
    <div className="app">
      {screen === 'home' && (
        <Home
          settings={settings}
          car={car}
          map={map}
          onNav={setScreen}
          onQuickRace={startRace}
          onPickCar={(id) => update({ carId: id })}
        />
      )}
      {screen === 'maps' && (
        <MapSelect
          settings={settings}
          onBack={() => setScreen('home')}
          onStart={startRace}
          onChange={(patch) => update(patch)}
        />
      )}
      {screen === 'campus' && (
        <CampusView quality={settings.quality} timeOfDay={settings.timeOfDay} onBack={() => setScreen('home')} />
      )}
      {screen === 'garage' && (
        <Garage
          settings={settings}
          onBack={() => setScreen('home')}
          onSelect={(id) => update({ carId: id })}
        />
      )}
      {screen === 'room' && (
        <Room
          settings={settings}
          onBack={() => setScreen('home')}
          onStart={(net) => {
            setNetRace(net);
            update({ mapId: net.room.mapId, laps: net.room.laps });
            startRace();
          }}
        />
      )}
      {screen === 'race' && (
        <RaceScreen
          settings={settings}
          map={map}
          net={netRace}
          onExit={exitRace}
          onFinish={handleFinish}
          onRestart={() => startRace()}
        />
      )}
      {screen === 'results' && result && (
        <Results
          result={result}
          settings={settings}
          map={map}
          onRestart={() => {
            exitRace();
            startRace();
          }}
          onMaps={() => {
            exitRace();
            setScreen('maps');
          }}
          onRanking={() => setScreen('ranking')}
          onHome={exitRace}
        />
      )}
      {screen === 'ranking' && (
        <Ranking
          settings={settings}
          onBack={() => setScreen(result ? 'results' : 'home')}
          onChange={(patch) => update(patch)}
        />
      )}
      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          cars={CARS}
          maps={MAPS}
          onBack={() => setScreen('home')}
          onChange={update}
          onResetBests={() => {
            try {
              Object.keys(localStorage)
                .filter((k) => k.startsWith('qishan.best.') || k.startsWith('qishan.scores.'))
                .forEach((k) => localStorage.removeItem(k));
            } catch {
              /* ignore */
            }
          }}
        />
      )}
    </div>
  );
}
