// Desenho da arma.
import { assetUrl } from '../../render/assets.js';
import './weapons.css';

export function WeaponIcon({ kind, size = 64 }) {
  return <img className="bl-weaponimg" src={assetUrl(`weapons/${kind}.webp`)} width={size} height={size} alt="" draggable={false} />;
}
