"""Generate reference sheets (orthographic turnarounds + multi-view) for the guns and the character
with Gemini, for modelling them by hand in Blender afterwards.

Usage:  python Tools/Art/gen_refs.py [names...]      (no names = everything not generated yet)
        python Tools/Art/gen_refs.py --force AR        (redo one)
Needs:  GEMINI_API_KEY (user environment variable; set once with:  setx GEMINI_API_KEY "...")
Output: Tools/Art/Refs/<name>_<sheet>.png and Tools/Art/Refs/prompts.json (what was asked)

Guns follow real firearm silhouettes (user's choice) in a toy-plastic cartoon material, without brands or logos.
The character is original (no existing game characters).
"""
import os, sys, json, time, winreg

from google import genai
from google.genai import types

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'Refs')
os.makedirs(OUT, exist_ok=True)
MODEL = os.environ.get('BAS_IMAGE_MODEL', 'gemini-2.5-flash-image')

STYLE = ('Toy-like cartoon style for a cheerful candy-land shooter game: chunky slightly rounded shapes, soft bevels, '
         'smooth glossy toy-plastic material, bright pastel two- or three-colour schemes with simple shading, no text, no logos, '
         'no brand names, no markings, no watermark. Clean game-asset concept art for a 3D modeller.')
GUN_SHEET = ('Orthographic reference sheet of ONE {desc} on a plain white background, all views at exactly the same scale and '
             'aligned on a shared horizontal centre line: top row = left side view (muzzle pointing right), right side view; '
             'bottom row = top view (muzzle pointing right), front view (looking down the barrel), and a 3/4 perspective view. '
             'Thin grey construction lines are fine. No hands, no characters.')
GUNS = {
    # Silhouette and parts follow the real firearm; the material is a chunky, rounded, brightly coloured toy.
    'AR': 'assault rifle with the silhouette and parts of an M4 carbine (collapsible stock, carry rail, curved 30-round magazine, short handguard)',
    'BR': 'battle rifle with the silhouette and parts of an AK-47 (curved banana magazine, gas tube above the barrel, fixed stock, front sight post)',
    'Burst': 'bullpup burst rifle with the silhouette of a FAMAS (carry handle running along the top, magazine behind the grip, short barrel)',
    'SMG': 'submachine gun with the silhouette and parts of an MP5 (slim curved magazine, retractable stock, drum-shaped front sight, short barrel)',
    'Vector': 'compact high-rate submachine gun with the silhouette of a Vector-style SMG (angular body with the magazine well below the barrel, folding stock, top rail)',
    'LMG': 'light machine gun with the silhouette and parts of an M249 (box magazine underneath, bipod folded under the barrel, carry handle, heavy stock)',
    'Shotgun': 'pump-action shotgun with the silhouette of a classic 870-style shotgun (long tube magazine under the barrel, pump forend, full stock)',
    'DMR': 'designated marksman rifle with the silhouette of an M14 (long barrel, straight 20-round magazine, full stock, small scope on top)',
    'Sniper': 'bolt-action sniper rifle with the silhouette of an AWM-style rifle (thumbhole stock, long fluted barrel with muzzle brake, large scope, bolt handle, bipod)',
    'Pistol': 'semi-automatic pistol with the silhouette and parts of an M1911 (slide, hammer, grip safety, straight magazine in the grip)',
    'Revolver': 'single-action revolver with the silhouette of a classic Peacemaker-style revolver (six-shot cylinder, long barrel, curved grip, hammer)',
}
CHAR_SHEET = ('Character turnaround reference sheet on a plain white background: front view, right side view, back view and 3/4 view, '
              'orthographic, same scale, standing in a relaxed A-pose, full body, feet on one shared ground line. ')
CHARACTER = ('ONE original chubby toy figure for a party shooter game: round head about one fifth of total height, simple cute face with '
             'big eyes, short sturdy body, short arms and legs, rounded mitten hands, wearing a plain one-piece suit and small helmet. '
             'The suit and helmet must be plain light grey so the game can recolour them per player; skin, face, belt and boots in fixed '
             'colours. Total height corresponds to 1.8 m. No weapon in hand. ')


def api_key():
    k = os.environ.get('GEMINI_API_KEY')
    if k:
        return k
    try:  # set with setx: lives in HKCU\Environment until a new shell is opened
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, 'Environment') as h:
            return winreg.QueryValueEx(h, 'GEMINI_API_KEY')[0]
    except OSError:
        return None


def jobs():
    j = {}
    for gid, desc in GUNS.items():
        j[f'Gun_{gid}_sheet'] = (STYLE + ' ' + GUN_SHEET.format(desc=desc), '16:9')
    j['Character_turnaround'] = (STYLE + ' ' + CHAR_SHEET + CHARACTER, '16:9')
    j['Character_detail'] = (STYLE + ' Close-up reference sheet of the same character\'s head (front, side, back) and hands, '
                             'plus a 3/4 view holding a rifle with both hands at chest height. ' + CHARACTER, '16:9')
    return j


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    key = api_key()
    if not key:
        sys.exit('GEMINI_API_KEY is not set')
    client = genai.Client(api_key=key)
    all_jobs = jobs()
    with open(os.path.join(OUT, 'prompts.json'), 'w', encoding='utf8') as f:
        json.dump(all_jobs, f, ensure_ascii=False, indent=1)
    names = [n for n in all_jobs if not args or any(a in n for a in args)]
    for name in names:
        path = os.path.join(OUT, name + '.png')
        if os.path.exists(path) and not force:
            print('skip', name)
            continue
        prompt, aspect = all_jobs[name]
        for attempt in range(3):
            try:
                resp = client.models.generate_content(
                    model=MODEL, contents=[prompt],
                    config=types.GenerateContentConfig(response_modalities=['IMAGE'],
                                                       image_config=types.ImageConfig(aspect_ratio=aspect)))
                parts = resp.candidates[0].content.parts if resp.candidates else []
                img = next((p.inline_data.data for p in parts if getattr(p, 'inline_data', None)), None)
                if not img:
                    raise RuntimeError('no image in response')
                with open(path, 'wb') as f:
                    f.write(img)
                print('ok', name, len(img), 'bytes')
                break
            except Exception as e:  # rate limits / transient errors
                print('retry', name, attempt + 1, str(e)[:200])
                time.sleep(8 * (attempt + 1))
        else:
            print('FAILED', name)


if __name__ == '__main__':
    main()
