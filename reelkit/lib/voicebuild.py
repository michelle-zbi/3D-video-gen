"""Moved to reelkit/audio/voicebuild.py (2026-11-26 regroup). This stub keeps `sys.path.insert(..., 'reelkit/lib'); import voicebuild`
and `from lib.voicebuild import ...` working: it loads the real module and re-exports its names."""
import importlib.util as _u, os as _o, sys as _s
_d = _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), '..', 'audio')
if _d not in _s.path: _s.path.insert(0, _d)
_spec = _u.spec_from_file_location('reelkit_audio_voicebuild', _o.path.join(_d, 'voicebuild.py'))
_m = _u.module_from_spec(_spec); _spec.loader.exec_module(_m)
globals().update({k: v for k, v in vars(_m).items() if not k.startswith('__')})
