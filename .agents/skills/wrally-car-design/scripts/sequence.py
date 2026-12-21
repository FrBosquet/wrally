"""One definition of editable views, axes and residual signs for every gate."""
PROFILE = {'front/side': ('front', 1, -1), 'side/rear': ('rear', 1, 1),
           'top/side': ('top', 0, 1)}
PAIRS = {'front': 'front/top', 'rear': 'top/rear'}


def rules(stage, priority):
    if stage == 0:
        return PROFILE
    if priority not in PAIRS:
        raise ValueError('Elige frontal o trasera después del perfil')
    if stage == 1:
        return {PAIRS[priority]: ('top', 1, 1 if priority == 'front' else -1)}
    remaining = 'rear' if priority == 'front' else 'front'
    return {PAIRS[remaining]: (remaining, 0, -1)}


def axes(stage, priority):
    return {v: axis for v, axis, _ in rules(stage, priority).values()}
