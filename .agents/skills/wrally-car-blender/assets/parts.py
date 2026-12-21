"""One node per WRALLY category, except for four independent wheels."""

REQUIRED = {
    'Body', 'Hood', 'Bumper_F', 'Bumper_R', 'Tailgate', 'Door_F',
    'Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR', 'Headlight', 'Taillight',
    'Glass', 'Exhaust', 'Interior', 'Seat', 'Chassis', 'Shock', 'Engine',
}
OPTIONAL = {'Roof', 'Door_R', 'Wing', 'Splitter', 'Spoiler', 'Canard',
            'Diffuser', 'RollCage'}


def check_parts(counts):
    """Count all triangles in each grouped category exactly once."""
    seen = set()
    base = extras = 0
    for name, count in counts:
        assert name not in seen and count > 0, ('Duplicate or empty part', name)
        seen.add(name)
        if name in REQUIRED or name in {'Fender_F', 'Fender_R'}:
            base += count
        elif name in OPTIONAL:
            extras += count
        else:
            raise ValueError(f'Unknown or split WRALLY category: {name}')
    missing = REQUIRED - seen
    assert not missing, ('Missing mandatory parts', sorted(missing))
    print(f'Triangles: mandatory {base}/5000, optional {extras}/2000')
    assert base <= 5000, ('Mandatory triangles', base)
    assert extras <= 2000, ('Optional triangles', extras)
    return base, extras
