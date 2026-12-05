document.addEventListener('DOMContentLoaded', () => {
    const maxPointsInput = document.getElementById('maxPoints');
    const achievedPointsInput = document.getElementById('achievedPoints');
    const calculateBtn = document.getElementById('calculateBtn');
    const resultContainer = document.getElementById('resultContainer');
    
    const percentOutput = document.getElementById('percentOutput');
    const pointsOutput = document.getElementById('pointsOutput');
    const gradeOutput = document.getElementById('gradeOutput');
    const bwHint = document.getElementById('bwHint');

    const gradeTable = [
        { points: '15', grade: '1+', minPercent: 95 },
        { points: '14', grade: '1', minPercent: 90 },
        { points: '13', grade: '1-', minPercent: 85 },
        { points: '12', grade: '2+', minPercent: 80 },
        { points: '11', grade: '2', minPercent: 75 },
        { points: '10', grade: '2-', minPercent: 70 },
        { points: '9', grade: '3+', minPercent: 65 },
        { points: '8', grade: '3', minPercent: 60 },
        { points: '7', grade: '3-', minPercent: 55 },
        { points: '6', grade: '4+', minPercent: 50 },
        { points: '5', grade: '4', minPercent: 45 },
        { points: '4', grade: '4-', minPercent: 40 },
        { points: '3', grade: '5+', minPercent: 33 },
        { points: '2', grade: '5', minPercent: 27 },
        { points: '1', grade: '5-', minPercent: 20 },
        { points: '0', grade: '6', minPercent: 0 }
    ];

    calculateBtn.addEventListener('click', () => {
        const maxPoints = parseFloat(maxPointsInput.value);
        const achievedPoints = parseFloat(achievedPointsInput.value);

        if (isNaN(maxPoints) || isNaN(achievedPoints) || maxPoints <= 0) {
            alert('Bitte gib gültige Zahlen ein. Die maximale Punktzahl muss größer als 0 sein.');
            return;
        }

        if (achievedPoints > maxPoints) {
            alert('Du kannst nicht mehr Punkte erreichen als maximal möglich sind.');
            return;
        }

        const percent = (achievedPoints / maxPoints) * 100;
        const roundedPercent = Math.ceil(percent);
        
        let foundEntry = gradeTable.find(entry => roundedPercent >= entry.minPercent);
        if (!foundEntry) foundEntry = gradeTable[gradeTable.length - 1];

        percentOutput.textContent = `${percent.toFixed(1)}%`;
        pointsOutput.textContent = foundEntry.points;
        gradeOutput.textContent = foundEntry.grade;
        
        if (percent < foundEntry.minPercent) {
            bwHint.classList.remove('hidden');
        } else {
            bwHint.classList.add('hidden');
        }

        resultContainer.classList.remove('hidden');
    });
});