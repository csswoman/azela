import { palette } from '@/lib/garden/growth';
import styles from './Garden.module.css';

function Flower({ kind, color }: { kind: number; color: string }) {
  if (kind === 10 || kind === 9)
    return (
      <g fill={color}>
        {Array.from({ length: kind === 10 ? 4 : 8 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + i * (kind === 10 ? 90 : 45) + ')'}
            d={
              kind === 10
                ? 'M0 1Q-23 -6 -17 -18Q-11 -26 0 -22Q17 -27 18 -16Q20 -6 0 1'
                : 'M0 0Q-11 -10 -8 -24L-3 -21L0 -25L4 -21L8 -24Q11 -10 0 0'
            }
            stroke="#93264b"
            strokeOpacity=".28"
          />
        ))}
        <circle r="7" fill={kind === 10 ? '#442840' : '#eca02e'} />
        <circle r="3" fill="#ffdc7c" />
      </g>
    );
  if (kind === 8)
    return (
      <g fill={color}>
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + 45 * i + ')'}
            d="M0 0Q-13 -12 0 -25Q13 -12 0 0"
            stroke="#703345"
            strokeOpacity=".25"
          />
        ))}
        <circle r="7" fill="#68304e" />
        <circle r="3" fill="#ffe7a2" />
      </g>
    );
  if (kind === 1)
    return (
      <g fill={color}>
        <path d="M-18 -15Q0 -1 16 -17Q20 14 0 15Q-19 13 -18 -15" />
        <path d="M-12 3Q-9 -11 0 -22Q12 -8 12 2L0 11Z" fill={color} />
        <path d="M-18 -15Q-1 -8 8 13Q-17 18 -18 -15" fill="#8c2042" opacity=".18" />
        <path d="M-4 12Q-2 -7 17 -17Q18 13 -4 12" fill="white" opacity=".24" />
      </g>
    );
  if (kind === 3)
    return (
      <g>
        {Array.from({ length: 13 }, (_, i) => (
          <ellipse
            key={i}
            cx={i % 2 ? 4 : -4}
            cy={10 - i * 2.7}
            rx={4.5 - i * 0.16}
            ry="6"
            transform={'rotate(' + (i % 2 ? 32 : -32) + ' 0 ' + (10 - i * 2.7) + ')'}
            fill={color}
            stroke="#553276"
            strokeOpacity=".23"
          />
        ))}
      </g>
    );
  const count = [12, 0, 5, 0, 15, 9, 5, 7, 8, 6][kind];
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={'rotate(' + (i * 360) / count + ')'}>
          <ellipse
            cy="-12"
            rx={count > 10 ? 4 : 10}
            ry={kind === 7 ? 14 : 11}
            fill={color}
            stroke="#8e4449"
            strokeOpacity=".18"
          />
          <path d="M0 -5L-1 -19L2 -8" fill="#a73147" opacity=".15" />
        </g>
      ))}
      {kind === 5 && (
        <g transform="rotate(20) scale(.62)">
          <Flower kind={2} color={color} />
        </g>
      )}
      <circle r={kind === 4 ? 11 : 6} fill={kind === 4 ? '#874630' : '#ef9b31'} />
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <circle key={r} transform={'rotate(' + r + ')'} cy="-4" r="1.45" fill="#ffdf7f" />
      ))}
      {kind === 6 && <path d="M-11 5Q0 -6 11 5Q8 24 0 13Q-10 24 -11 5" fill="#9a3569" />}
    </g>
  );
}

export function Plant({
  kind,
  color,
  stage,
  pot,
  active,
}: {
  kind: number;
  color: number;
  stage: number;
  pot: number;
  active: boolean;
}) {
  const petal = palette[color];
  const clay = ['#cb7852', '#638d88', '#b16c8e', '#e1edf0'][pot];
  const top = [74, 50, 41, 31, 30, 30][stage];
  return (
    <svg aria-hidden="true" viewBox="0 0 120 144" className={styles.plant}>
      <ellipse cx="60" cy="135" rx="46" ry="6" fill="#713d32" opacity=".16" />
      <ellipse cx="60" cy="94" rx="32" ry="7" fill="#734738" />
      <g className={styles.sway}>
        {stage >= 4 &&
          [-1, 1].map((dir) => (
            <g key={dir} transform={'translate(60 90) scale(' + dir + ' 1)'}>
              <path d="M0 0Q20 -30 35 -65" fill="none" stroke="#497d4e" strokeWidth="2" />
              <g transform="translate(35 -65) scale(.53)">
                <Flower kind={kind} color={petal} />
              </g>
              {stage >= 5 && (
                <g transform="translate(40 -21) scale(.47)">
                  <Flower kind={kind} color={petal} />
                </g>
              )}
            </g>
          ))}
        <path d={'M60 98 Q48 73 60 ' + top} stroke="#407654" strokeWidth="3.8" fill="none" />
        {[0, 1, 2, 3].slice(0, stage < 1 ? 2 : stage + 2).map((i) => (
          <g key={i} transform={'translate(56 ' + (94 - i * 10) + ') scale(' + (i % 2 ? -1 : 1) + ' 1)'}>
            <path d="M0 0C-31 3 -26 -18 -46 -25Q-8 -33 0 0" fill={i % 2 ? '#447e64' : '#70a261'} />
            <path d="M-1 0Q-15 -18 -36 -23" fill="none" stroke="#d4e8a0" strokeWidth="1.5" />
          </g>
        ))}
        {stage >= 2 &&
          [-1, 1].map((side) => (
            <g key={side} transform={'translate(58 90) scale(' + side + ' 1)'}>
              <path d="M0 0Q22 -12 30 -40" fill="none" stroke="#477951" strokeWidth="2.6" />
              <g transform="translate(30 -41) rotate(16) scale(.56)">
                {stage >= 3 ? (
                  <Flower kind={kind} color={petal} />
                ) : (
                  <ellipse cy="-6" rx="10" ry="15" fill={petal} />
                )}
              </g>
            </g>
          ))}
        <g
          transform={
            'translate(60 ' +
            top +
            ') rotate(' +
            (kind % 2 ? 6 : -7) +
            ') scale(' +
            (stage === 0 ? 0.68 : 1) +
            ')'
          }
        >
          {stage === 0 ? (
            <path d="M0 6 Q-14 -10 6 -21 Q14 -5 0 6" fill="#81b955" />
          ) : stage < 2 ? (
            <g>
              <ellipse cy="-6" rx="10" ry="14" fill={petal} />
              <path d="M0 10Q-10 9 -12 -8L0 0L12 -8Q10 9 0 10" fill="#5a9056" />
            </g>
          ) : (
            <Flower kind={kind} color={petal} />
          )}
        </g>
      </g>
      <path d="M28 97H92L84 130Q81 139 39 134Q35 133 34 129Z" fill={clay} />
      <path d="M29 99H46L51 135L37 133Z" fill="#672f32" opacity=".17" />
      <rect x="25" y="94" width="70" height="11" rx="4" fill={clay} />
      <path d="M29 96H91M35 108H85" stroke="#fff3ce" strokeWidth="2" opacity=".6" />
      {pot === 3 ? (
        <g fill="#4870a5">
          {[43, 60, 77].map((x) => (
            <path key={x} transform={'translate(' + x + ' 120)'} d="M0 -9L6 0L0 9L-6 0Z" />
          ))}
        </g>
      ) : pot === 1 ? (
        <path
          d="M35 117L44 125L52 117L60 125L68 117L76 125L85 117"
          stroke="#fff5dd"
          strokeWidth="3"
          fill="none"
        />
      ) : (
        <path d="M60 128C38 114 57 110 60 117C65 109 81 115 60 128" fill="#ffe5bd" />
      )}
      {active && (
        <path d="M99 63Q99 78 112 78Q99 78 99 93Q99 78 86 78Q99 78 99 63" fill="#fff7a8" stroke="#c57828" />
      )}
    </svg>
  );
}

export function Landscape({ night, decor, points }: { night: boolean; decor: boolean; points: number }) {
  return (
    <>
      <svg className={styles.landscape} aria-hidden="true" viewBox="0 0 600 540" preserveAspectRatio="none">
        <path d="M0 183Q104 92 233 175T600 130V540H0" fill="#9dc48c" opacity=".52" />
        <path d="M0 238Q124 124 313 206T600 178V540H0" fill="#669e89" opacity=".38" />
        <g fill="none" stroke="#fffbea" strokeWidth="7" opacity=".64">
          {[0, 150, 300, 450].map((x) => (
            <path key={x} d={'M' + x + ' 540V90a75 75 0 0 1 150 0V540'} />
          ))}
          <path d="M0 94H600" />
        </g>
        {[0, 600].map((x) => (
          <g key={x} transform={'translate(' + x + ' 0) scale(' + (x ? -1 : 1) + ' 1)'}>
            <path d="M90 0Q2 23 23 144T6 324" stroke="#558366" strokeWidth="4" fill="none" />
            {Array.from({ length: 14 }, (_, i) => (
              <path
                key={i}
                transform={
                  'translate(' +
                  (i < 2 ? 51 - i * 20 : 22) +
                  ' ' +
                  (17 + i * 15) +
                  ') rotate(' +
                  (i % 2 ? 8 : 95) +
                  ')'
                }
                d="M0 0Q34 -10 33 23Q11 27 0 0"
                fill={i % 2 ? '#62906b' : '#86af6c'}
              />
            ))}
          </g>
        ))}
      </svg>
      <div aria-hidden="true" className={styles.sun}>
        {night && <i />}
      </div>
      {decor && points >= 21 && (
        <svg
          aria-hidden="true"
          className={styles.butterfly}
          style={{ top: '45%', left: '18%', width: '5%' }}
          viewBox="0 0 46 38"
        >
          <path d="M20 22C-10 3 20 -7 24 18C27 -7 48 8 28 21" fill="#fff" stroke="#679596" />
          <ellipse cx="23" cy="25" rx="15" ry="10" fill="#ffd056" stroke="#643f35" strokeWidth="2" />
          <path d="M16 16Q10 24 16 34M25 16Q19 24 25 34" fill="none" stroke="#643f35" strokeWidth="4" />
          <circle cx="32" cy="23" r="2" />
        </svg>
      )}
      {decor && points >= 90 && (
        <svg
          aria-hidden="true"
          className={styles.butterfly}
          style={{ top: '6%', left: '52%', width: '9%' }}
          viewBox="0 0 90 65"
        >
          <path d="M3 20L34 18L28 26Z" fill="#553448" />
          <path d="M28 25Q26 5 46 19L82 58L50 43Q29 40 28 25" fill="#17786d" />
          <path d="M43 32Q54 6 83 1Q72 32 43 32" fill="#389f9b" />
          <path d="M29 25Q33 39 47 37L39 23Z" fill="#fa8a87" />
          <circle cx="34" cy="20" r="2" />
        </svg>
      )}
      {decor &&
        [1, 2].map((i) => (
          <svg aria-hidden="true" key={i} viewBox="0 0 42 32" className={styles.butterfly}>
            <path
              d="M21 20C-11 -26 1 35 12 21Q10 35 21 23Q32 35 30 21C41 35 53 -26 21 20"
              fill={i === 1 ? '#ec7856' : '#ab6ba7'}
              stroke="#fff4cc"
              strokeWidth="1.5"
            />
            <path d="M21 24V15L16 8M21 15L26 8" fill="none" stroke="#5d443d" strokeWidth="2" />
          </svg>
        ))}
    </>
  );
}
