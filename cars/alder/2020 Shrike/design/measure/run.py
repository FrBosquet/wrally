# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy"]
# ///
"""Run the skill's measure.py on this car with the rear track and the wheelbase held.

    uv run measure/run.py <skill scripts folder>

The renders alone leave a flat valley: a rear rim face from 870 to 1010 mm off the centre costs almost the same error.
Held at 3.25 and 9.0 rim radii, which stays near the best fit and gives believable proportions.
"""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, sys.argv[1])
import measure as M
free = M.Solver.residual
M.Solver.residual = lambda self, p: np.r_[free(self, p), (p[16]-3.25)*300, (p[14]-9.0)*300]
sys.argv = ['measure.py', str(Path(__file__).resolve().parent.parent)]
if __name__ == '__main__':
    M.main()
