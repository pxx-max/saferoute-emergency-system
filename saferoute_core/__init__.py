"""SafeRoute core package - Emergency Response & Incident Management.

Modules
-------
constants   immutable tuple enums and area coordinates
validators  regex validation + regex search (doctests)
models      OOP hierarchy: Entity -> Incident / ResponseTeam / Assignment
utils       decorators (@audit_log, @require_available_team), closure ID generator, generator
storage     CSV / JSON file handling (local ./data or /tmp on Vercel)
manager     EmergencyManager: incidents, teams, dispatch workflow
analytics   functional-programming + NumPy analytics (doctests)
charts      Matplotlib (Agg) PNG charts
reports     area-wise & performance report exporters
"""

from .manager import EmergencyManager, NotFoundError
from .models import Assignment, Entity, Incident, ResponseTeam
from .storage import DataStore

__all__ = ["EmergencyManager", "NotFoundError", "Entity", "Incident", "ResponseTeam", "Assignment", "DataStore"]
__version__ = "1.0.0"
