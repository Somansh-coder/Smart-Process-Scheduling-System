let processes = [];
let processId = 1;
let allResults = {};

function addProcess() {
    const arrivalInput = document.getElementById('arrivalTime');
    const burstInput = document.getElementById('burstTime');
    
    const arrival = parseInt(arrivalInput.value);
    const burst = parseInt(burstInput.value);

    if (isNaN(arrival) || isNaN(burst) || arrival < 0 || burst < 1) {
        alert('Please enter valid positive numbers (Arrival ≥ 0, Burst ≥ 1)');
        return;
    }

    const newProcess = {
        id: processId++,
        arrival: arrival,
        burst: burst,
        remaining: burst,
        start: -1,
        finish: -1,
        waiting: 0,
        turnaround: 0
    };

    processes.push(newProcess);
    arrivalInput.value = '';
    burstInput.value = '';
    arrivalInput.focus();
    
    updateProcessTable();
}

function updateProcessTable() {
    const tableBody = document.querySelector('#processTable tbody');
    tableBody.innerHTML = '';

    if (processes.length === 0) {
        const row = tableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 4;
        cell.textContent = 'No processes added yet';
        cell.style.textAlign = 'center';
        cell.style.color = '#6c757d';
        return;
    }

    processes.forEach(process => {
        const row = tableBody.insertRow();
        row.insertCell().textContent = process.id;
        row.insertCell().textContent = process.arrival;
        row.insertCell().textContent = process.burst;
        
        const actionCell = row.insertCell();
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn btn-danger';
        deleteBtn.innerHTML = '<i class="fas fa-trash"></i>';
        deleteBtn.onclick = () => removeProcess(process.id);
        actionCell.appendChild(deleteBtn);
    });
}

function removeProcess(id) {
    processes = processes.filter(p => p.id !== id);
    // Reset processId if we're removing all processes
    if (processes.length === 0) {
        processId = 1;
    }
    updateProcessTable();
}

function runScheduler() {
    if (processes.length === 0) {
        alert('Please add at least one process first');
        return;
    }

    // Clone processes to avoid modifying originals
    const processesCopy = JSON.parse(JSON.stringify(processes));
    
    allResults = {
        fcfs: FCFS(JSON.parse(JSON.stringify(processesCopy))),
        sjf: SJF(JSON.parse(JSON.stringify(processesCopy))),
        rr: roundRobin(JSON.parse(JSON.stringify(processesCopy)), 2),
        adaptive: adaptiveScheduler(JSON.parse(JSON.stringify(processesCopy)))
    };

    displayResults(allResults);
    renderAllGanttCharts(allResults);
    updateMetrics(allResults.adaptive);
}

function FCFS(processes) {
    // Sort by arrival time
    processes.sort((a, b) => a.arrival - b.arrival);
    
    let currentTime = 0;
    const timeline = [];

    for (const process of processes) {
        // Process can't start before it arrives
        const start = Math.max(process.arrival, currentTime);
        const end = start + process.burst;
        
        timeline.push({ 
            process: process.id, 
            start: start, 
            end: end 
        });
        
        // Update process tracking
        process.start = start;
        process.finish = end;
        currentTime = end;
    }

    return calculateMetrics(processes, timeline, 'FCFS');
}

function SJF(processes) {
    // Sort by arrival time
    processes.sort((a, b) => a.arrival - b.arrival);
    
    const timeline = [];
    let currentTime = 0;
    const readyQueue = [];
    let index = 0;

    while (index < processes.length || readyQueue.length > 0) {
        // Add arriving processes to ready queue
        while (index < processes.length && processes[index].arrival <= currentTime) {
            readyQueue.push(processes[index++]);
        }

        // If nothing is ready, jump to next arrival
        if (readyQueue.length === 0) {
            currentTime = processes[index]?.arrival || currentTime;
            continue;
        }

        // Sort ready queue by burst time (SJF)
        readyQueue.sort((a, b) => a.burst - b.burst);
        const currentProcess = readyQueue.shift();

        const start = currentTime;
        const end = start + currentProcess.burst;
        timeline.push({ 
            process: currentProcess.id, 
            start: start, 
            end: end 
        });

        currentProcess.start = start;
        currentProcess.finish = end;
        currentTime = end;
    }

    return calculateMetrics(processes, timeline, 'SJF');
}

function roundRobin(processes, quantum) {
    // Initialize remaining time
    processes = processes.map(p => ({ 
        ...p, 
        remaining: p.burst 
    }));
    
    // Sort by arrival time
    processes.sort((a, b) => a.arrival - b.arrival);
    
    const timeline = [];
    let currentTime = 0;
    const queue = [];
    let currentProcess = null;
    let index = 0;

    while (index < processes.length || queue.length > 0 || currentProcess) {
        // Add arriving processes to queue
        while (index < processes.length && processes[index].arrival <= currentTime) {
            queue.push(processes[index++]);
        }

        // If no process is running, take next from queue
        if (!currentProcess && queue.length > 0) {
            currentProcess = queue.shift();
            // Set start time if not set
            if (currentProcess.start === -1) {
                currentProcess.start = currentTime;
            }
        }

        // If still no process, jump to next arrival
        if (!currentProcess) {
            if (index < processes.length) {
                currentTime = processes[index].arrival;
            }
            continue;
        }

        // Execute for quantum or remaining time, whichever is smaller
        const execTime = Math.min(quantum, currentProcess.remaining);
        timeline.push({
            process: currentProcess.id,
            start: currentTime,
            end: currentTime + execTime
        });

        currentTime += execTime;
        currentProcess.remaining -= execTime;

        if (currentProcess.remaining <= 0) {
            // Process finished
            currentProcess.finish = currentTime;
            currentProcess = null;
        } else {
            // Put back in queue
            queue.push(currentProcess);
            currentProcess = null;
        }
    }

    return calculateMetrics(processes, timeline, 'Round Robin');
}

function adaptiveScheduler(processes) {
    const algorithms = [
        p => FCFS(JSON.parse(JSON.stringify(p))),
        p => SJF(JSON.parse(JSON.stringify(p))),
        p => roundRobin(JSON.parse(JSON.stringify(p)), 2)
    ];

    const results = algorithms.map(algo => algo(processes));
    const best = results.reduce((best, curr) => 
        curr.avgWaiting < best.avgWaiting ? curr : best);

    return {
        ...best,
        name: `Adaptive (${best.name})`
    };
}

function calculateMetrics(processes, timeline, algorithmName) {
    let totalWaiting = 0;
    let totalTurnaround = 0;

    for (const process of processes) {
        process.waiting = process.start - process.arrival;
        process.turnaround = process.finish - process.arrival;
        totalWaiting += process.waiting;
        totalTurnaround += process.turnaround;
    }

    const totalTime = timeline.length > 0 ? 
        timeline[timeline.length - 1].end : 0;
        
    const cpuUtil = totalTime > 0 ?
        (timeline.reduce((sum, t) => sum + (t.end - t.start), 0) / totalTime) * 100 :
        0;

    return {
        name: algorithmName,
        avgWaiting: totalWaiting / processes.length || 0,
        avgTurnaround: totalTurnaround / processes.length || 0,
        cpuUtilization: cpuUtil.toFixed(2),
        timeline: timeline,
        processes: processes
    };
}

function renderAllGanttCharts(results) {
    const container = document.getElementById('allGanttCharts');
    container.innerHTML = '';
    
    // Render charts for each algorithm
    renderAlgorithmGanttChart(container, results.fcfs);
    renderAlgorithmGanttChart(container, results.sjf);
    renderAlgorithmGanttChart(container, results.rr);
    
    // Find and highlight the best algorithm
    const best = Object.values(results).reduce((best, curr) => 
        curr.avgWaiting < best.avgWaiting ? curr : best);
    
    // Add best algorithm section
    const bestSection = document.createElement('div');
    bestSection.className = 'algorithm-section';
    bestSection.innerHTML = `
        <h3><i class="fas fa-trophy"></i> Best Algorithm: ${best.name}</h3>
        <p>This algorithm had the lowest average waiting time of ${best.avgWaiting.toFixed(2)}</p>
    `;
    container.appendChild(bestSection);
    
    // Render the best chart
    renderSingleGanttChart(bestSection, best);
}

function renderAlgorithmGanttChart(container, result) {
    const section = document.createElement('div');
    section.className = 'algorithm-section';
    section.innerHTML = `<h3><i class="fas fa-project-diagram"></i> ${result.name} Scheduling</h3>`;
    container.appendChild(section);
    
    renderSingleGanttChart(section, result);
}

function renderSingleGanttChart(container, result) {
    const timeline = result.timeline;
    const processes = result.processes;
    
    if (!timeline || timeline.length === 0) {
        container.innerHTML += '<p>No scheduling data available</p>';
        return;
    }

    const maxTime = timeline[timeline.length - 1].end;
    
    const chartContainer = document.createElement('div');
    chartContainer.className = 'chart-container';
    const ganttWrapper = document.createElement('div');
    ganttWrapper.className = 'gantt-wrapper';
    chartContainer.appendChild(ganttWrapper);
    container.appendChild(chartContainer);

    // Create header row with time units
    const headerRow = document.createElement('div');
    headerRow.className = 'gantt-header';
    
    const labelCell = document.createElement('div');
    labelCell.className = 'gantt-header-cell';
    labelCell.style.minWidth = '120px';
    labelCell.textContent = 'Time →';
    headerRow.appendChild(labelCell);
    
    for (let t = 0; t <= maxTime; t++) {
        const timeCell = document.createElement('div');
        timeCell.className = 'gantt-header-cell';
        timeCell.textContent = t;
        headerRow.appendChild(timeCell);
    }
    
    ganttWrapper.appendChild(headerRow);

    // Create execution timeline row
    const execRow = document.createElement('div');
    execRow.className = 'gantt-row';
    
    const execLabel = document.createElement('div');
    execLabel.className = 'gantt-row-label';
    execLabel.textContent = 'Execution';
    execRow.appendChild(execLabel);
    
    for (let t = 0; t <= maxTime; t++) {
        const cell = document.createElement('div');
        cell.className = 'gantt-cell';
        
        const processAtTime = timeline.find(item => t >= item.start && t < item.end);
        if (processAtTime) {
            cell.classList.add('executing');
            cell.textContent = `P${processAtTime.process}`;
        } else {
            cell.classList.add('idle');
        }
        
        execRow.appendChild(cell);
    }
    
    ganttWrapper.appendChild(execRow);

    // Create arriving processes row
    const arrivingRow = document.createElement('div');
    arrivingRow.className = 'gantt-row';
    
    const arrivingLabel = document.createElement('div');
    arrivingLabel.className = 'gantt-row-label';
    arrivingLabel.textContent = 'Arriving';
    arrivingRow.appendChild(arrivingLabel);
    
    for (let t = 0; t <= maxTime; t++) {
        const cell = document.createElement('div');
        cell.className = 'gantt-cell';
        
        const arrivingProcesses = processes.filter(p => p.arrival === t);
        if (arrivingProcesses.length > 0) {
            cell.classList.add('arriving');
            const processList = document.createElement('div');
            processList.className = 'process-list';
            arrivingProcesses.forEach(p => {
                const processItem = document.createElement('span');
                processItem.className = 'process-item';
                processItem.textContent = `P${p.id}`;
                processList.appendChild(processItem);
            });
            cell.appendChild(processList);
        } else {
            cell.classList.add('idle');
        }
        
        arrivingRow.appendChild(cell);
    }
    
    ganttWrapper.appendChild(arrivingRow);

// Create waiting processes row (FIXED to exclude completed processes)
const waitingRow = document.createElement('div');
waitingRow.className = 'gantt-row';

const waitingLabel = document.createElement('div');
waitingLabel.className = 'gantt-row-label';
waitingLabel.textContent = 'Waiting';
waitingRow.appendChild(waitingLabel);

for (let t = 0; t <= maxTime; t++) {
    const cell = document.createElement('div');
    cell.className = 'gantt-cell';
    
    // Get processes that have arrived but aren't executing or completed at this time
    const arrivedProcesses = processes.filter(p => p.arrival <= t);
    const executingProcess = timeline.find(item => t >= item.start && t < item.end);
    const completedProcesses = processes.filter(p => p.finish <= t);
    
    const waitingProcesses = arrivedProcesses.filter(p => 
        (!executingProcess || p.id !== executingProcess.process) &&
        !completedProcesses.some(cp => cp.id === p.id)
    );
    
    if (waitingProcesses.length > 0) {
        cell.classList.add('waiting');
        const queueContainer = document.createElement('div');
        queueContainer.className = 'waiting-queue';
        
        waitingProcesses.forEach(p => {
            const processItem = document.createElement('div');
            processItem.className = 'waiting-process';
            processItem.textContent = `P${p.id}`;
            queueContainer.appendChild(processItem);
        });
        
        cell.appendChild(queueContainer);
    } else {
        cell.classList.add('idle');
    }
    
    waitingRow.appendChild(cell);
}

ganttWrapper.appendChild(waitingRow);

    // Add metrics summary
    const metricsDiv = document.createElement('div');
    metricsDiv.style.marginTop = '15px';
    metricsDiv.innerHTML = `
        <p><strong>Average Waiting Time:</strong> ${result.avgWaiting.toFixed(2)}</p>
        <p><strong>Average Turnaround Time:</strong> ${result.avgTurnaround.toFixed(2)}</p>
        <p><strong>CPU Utilization:</strong> ${result.cpuUtilization}%</p>
    `;
    container.appendChild(metricsDiv);
}

function updateMetrics(result) {
    const metricsGrid = document.getElementById('metricsGrid');
    metricsGrid.innerHTML = `
        <div class="metric-card">
            <div class="metric-label">Average Waiting Time</div>
            <div class="metric-value">${result.avgWaiting.toFixed(2)}</div>
            <div class="metric-label">time units</div>
        </div>
        <div class="metric-card">
            <div class="metric-label">Average Turnaround Time</div>
            <div class="metric-value">${result.avgTurnaround.toFixed(2)}</div>
            <div class="metric-label">time units</div>
        </div>
        <div class="metric-card">
            <div class="metric-label">CPU Utilization</div>
            <div class="metric-value">${result.cpuUtilization}%</div>
            <div class="metric-label">efficiency</div>
        </div>
        <div class="metric-card">
            <div class="metric-label">Total Processes</div>
            <div class="metric-value">${processes.length}</div>
            <div class="metric-label">in queue</div>
        </div>
    `;
}

function displayResults(results) {
    const resultsTable = document.querySelector('#resultsTable tbody');
    resultsTable.innerHTML = '';

    Object.values(results).forEach(result => {
        const row = resultsTable.insertRow();
        row.insertCell().textContent = result.name;
        row.insertCell().textContent = result.avgWaiting.toFixed(2);
        row.insertCell().textContent = result.avgTurnaround.toFixed(2);
        row.insertCell().textContent = result.cpuUtilization + '%';
    });
}

function switchTab(event, tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Deactivate all tab buttons
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Activate selected tab
    document.getElementById(`${tabName}-tab`).classList.add('active');
    
    // Activate selected tab button
    event.currentTarget.classList.add('active');
}

function clearAll() {
    processes = [];
    processId = 1;
    updateProcessTable();
    document.querySelector('#resultsTable tbody').innerHTML = '';
    document.getElementById('bestAlgorithm').innerHTML = '';
    document.getElementById('metricsGrid').innerHTML = '';
    document.getElementById('allGanttCharts').innerHTML = '';
}

// Initialize the UI
window.onload = function() {
    updateProcessTable();
};
